import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, addUser, as, addParcel, addJourney, one, A, B } from './db';

test('signup creates profiles, even for a shared or missing phone number', async () => {
  const db = await freshDb();
  await addUser(db, A, 'sender'); await addUser(db, B, null);
  const p = await one(db, 'select * from user_profiles where id=$1', [A]);
  assert.equal(p.role, 'sender'); assert.equal(p.first_name, 'Ua'); assert.equal(p.is_email_verified, false);
  assert.equal((await one(db, 'select role from user_profiles where id=$1', [B])).role, null);
  await db.query('update auth.users set email_confirmed_at = now() where id=$1', [A]);
  assert.equal((await one(db, 'select is_email_verified v from user_profiles where id=$1', [A])).v, true);
});

test('signup metadata cannot grant admin or an invalid role', async () => {
  const db = await freshDb();
  await db.query(`insert into auth.users (id,email,raw_user_meta_data) values ($1,'e@x.test','{"role":"admin","is_admin":true}')`, [A]);
  const p = await one(db, 'select role, is_admin from user_profiles where id=$1', [A]);
  assert.deepEqual(p, { role: null, is_admin: false });
});

test('a user without a profile is healed by ensure_profile', async () => {
  const db = await freshDb();
  await addUser(db, A, 'sender');
  await db.query('delete from user_profiles where id=$1', [A]);
  const [r] = await as<any>(db, 'authenticated', A, 'select * from ensure_profile()');
  assert.equal(r.id, A);
});

test('row security: own rows only, no self-crediting, no service functions', async () => {
  const db = await freshDb();
  await addUser(db, A, 'sender'); await addUser(db, B, 'carrier');
  const parcel = await addParcel(db); await addJourney(db);
  assert.equal((await as(db, 'authenticated', B, 'select * from user_profiles')).length, 1);
  assert.equal((await as(db, 'authenticated', B, 'select * from parcel_requests')).length, 0);
  assert.equal((await as(db, 'authenticated', A, 'select * from parcel_requests')).length, 1);
  assert.equal((await as(db, 'authenticated', A, 'select * from train_journeys')).length, 0);
  const denied = (role: string, sql: string, p: unknown[] = []) => assert.rejects(as(db, role, B, sql, p), /permission denied/);
  await denied('authenticated', 'update user_profiles set payout_ready = true');
  await denied('authenticated', 'update user_profiles set is_admin = true');
  await denied('authenticated', 'update user_profiles set is_aadhaar_verified = true');
  await denied('authenticated', `update parcel_requests set status = 'DELIVERED'`);
  await denied('authenticated', 'select * from parcel_secrets');
  await denied('authenticated', 'select * from payment_records');
  for (const table of ['refunds', 'payout_accounts', 'carrier_payouts', 'contact_messages']) for (const role of ['authenticated', 'anon']) await denied(role, `select * from ${table}`);
  await denied('authenticated', 'select reserve_parcel($1,$2,$1)', [B, parcel]);
  for (const role of ['authenticated', 'anon']) await denied(role, `select save_contact_message('a','b','c','d','e')`);
  await denied('authenticated', 'select queue_refund($1, $2)', [parcel, 'x']);
  await denied('authenticated', 'select mark_payout_paid($1,$1,$2)', [B, 'x']);
  await denied('anon', 'select * from user_profiles');
  await denied('anon', 'select * from ensure_profile()');
  await as(db, 'authenticated', B, `update user_profiles set first_name='New', role='sender'`);
  assert.equal((await one(db, 'select first_name f from user_profiles where id=$1', [B])).f, 'New');
  assert.equal((await one(db, 'select first_name f from user_profiles where id=$1', [A])).f, 'Ua');
  assert.equal((await as(db, 'anon', '', `select * from search_stations('bra')`)).length, 1);
});
