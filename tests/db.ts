// In-process Postgres with the bits of Supabase the migration relies on.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { after } from 'node:test';

// An open PGlite keeps the process alive long after the tests finish.
const open: PGlite[] = [];
after(() => Promise.all(open.filter(db => !db.closed).map(db => db.close())));

export const A = '00000000-0000-0000-0000-00000000000a'; // sender
export const B = '00000000-0000-0000-0000-00000000000b'; // carrier
export const C = '00000000-0000-0000-0000-00000000000c'; // second carrier

export async function freshDb() {
  const db = new PGlite();
  open.push(db);
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; grant usage on schema auth to anon, authenticated, service_role;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}', email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
    -- Supabase grants everything by default; the migration must take it away.
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  `);
  await db.exec(readFileSync(new URL('../supabase/migrations/20261230000000_baseline.sql', import.meta.url), 'utf8'));
  await db.exec(`
    insert into railway_stations values ('AAA','ALPHA'),('BBB','BRAVO JN'),('CCC','CHARLIE'),('DDD','DELTA');
    insert into train_stops (train_no, sequence, station_code, distance_km) values
      ('12951',1,'AAA',0),('12951',2,'BBB',100),('12951',3,'CCC',250),('12951',4,'DDD',400);`);
  return db;
}

export type Db = Awaited<ReturnType<typeof freshDb>>;

export async function addUser(db: Db, id: string, role: string | null, balance = 0) {
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, `${id.slice(-1)}@x.test`, JSON.stringify({ first_name: 'U' + id.slice(-1), last_name: 'T', phone: '9876543210', role })]);
  await db.query('update user_profiles set wallet_balance = $2 where id = $1', [id, balance]);
}

export async function as<T>(db: Db, role: string, uid: string, sql: string, params: unknown[] = []): Promise<T[]> {
  return db.transaction(async tx => {
    await tx.query(`select set_config('request.uid', $1, true)`, [uid]);
    await tx.exec(`set local role ${role}`);
    return (await tx.query<T>(sql, params)).rows;
  });
}

export async function call(db: Db, fn: string, ...args: unknown[]): Promise<any> {
  const ph = args.map((_, i) => `$${i + 1}`).join(',');
  return (await as<{ r: any }>(db, 'service_role', '', `select ${fn}(${ph}) as r`, args))[0].r;
}

export async function addParcel(db: Db, from = 'BBB', to = 'CCC', fare = 200): Promise<string> {
  const r = await db.query<{ id: string }>(`insert into parcel_requests
    (sender_id,pickup_station,pickup_station_code,drop_station,drop_station_code,weight,length,width,height,parcel_type,receiver_name,receiver_phone,preferred_date,estimated_fare)
    values ($1,'P',$2,'D',$3,1,10,10,10,'documents','Ravi','9876500000',ist_today()+5,$4) returning id`, [A, from, to, fare]);
  return r.rows[0].id;
}

export async function addJourney(db: Db, carrier = B, days = 5, pnr = '1234567890'): Promise<string> {
  const r = await db.query<{ id: string }>(`insert into train_journeys
    (carrier_id,pnr,train_number,source_station,source_station_code,destination_station,destination_station_code,journey_date,departure_time)
    values ($1,$2,'12951','ALPHA','AAA','DELTA','DDD',ist_today()+$3::int,'10:00') returning id`, [carrier, pnr, days]);
  return r.rows[0].id;
}

export async function order(db: Db, user: string, parcel: string | null, id: string, paise: number) {
  await db.query(`insert into payment_records (user_id, parcel_request_id, purpose, razorpay_order_id, amount_paise) values ($1,$2,$3,$4,$5)`,
    [user, parcel, parcel ? 'parcel' : 'wallet_topup', id, paise]);
}

export const one = async (db: Db, sql: string, p: unknown[] = []) => (await db.query<any>(sql, p)).rows[0];
export const wallet = async (db: Db, id: string) => {
  const r = await one(db, 'select wallet_balance b, locked_amount l from user_profiles where id=$1', [id]);
  return [Number(r.b), Number(r.l)];
};
