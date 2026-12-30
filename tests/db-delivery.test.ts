import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, addUser, addParcel, addJourney, order, call, one, deposit, refunded, as, A, B, C, type Db } from './db';

async function paid(db: Db, from?: string, to?: string) {
  const p = await addParcel(db, from, to); const o = 'o' + p;
  await order(db, A, p, o, 20000); await call(db, 'apply_captured_payment', o, 'pay' + p, 20000, 'upi');
  return p;
}
async function setup(days = 5) {
  const db = await freshDb();
  await addUser(db, A, 'sender'); await addUser(db, B, 'carrier'); await addUser(db, C, 'carrier');
  return { db, j: await addJourney(db, B, days) };
}

test('matching works along the route, in the right direction', async () => {
  const { db } = await setup();
  const mid = await paid(db, 'BBB', 'CCC'); await paid(db, 'CCC', 'BBB'); await addParcel(db);
  const rows = await as<any>(db, 'service_role', '', 'select * from available_parcels($1)', [B]);
  assert.deepEqual(rows.map(r => r.parcel_id), [mid]);
  assert.equal(rows[0].receiver_phone, undefined);
  assert.equal(Number((await one(db, `select station_distance('ddd','BBB') d`)).d), 300);
});

test('deposit accepts the parcel; delivery refunds it and records 70% as owed', async () => {
  const { db, j } = await setup(); const p = await paid(db); const j2 = await addJourney(db, C, 5, '1111111111');
  assert.equal((await call(db, 'reserve_parcel', A, p, j)).error, 'not_a_carrier');
  assert.equal((await call(db, 'reserve_parcel', C, p, j)).error, 'journey_mismatch');
  assert.equal((await call(db, 'reserve_parcel', B, p, j)).ok, true);
  assert.equal((await call(db, 'reserve_parcel', C, p, j2)).error, 'parcel_reserved');
  assert.equal((await as(db, 'service_role', '', 'select * from available_parcels($1)', [C])).length, 0);
  assert.equal((await as(db, 'service_role', '', 'select * from available_parcels($1)', [B])).length, 1);
  assert.equal((await one(db, 'select status s from parcel_requests where id=$1', [p])).s, 'SEARCHING_CARRIER', 'reserving is not accepting');
  const d = await deposit(db, B, p, j);
  assert.equal(d.refunded, false);
  assert.equal((await call(db, 'reserve_parcel', C, p, j2)).error, 'parcel_unavailable');
  const p2 = await paid(db);
  assert.equal((await call(db, 'reserve_parcel', B, p2, j)).error, 'already_carrying');
  assert.equal((await as(db, 'authenticated', B, 'delete from train_journeys where id=$1 returning id', [j])).length, 0);
  const otp = (await one(db, 'select delivery_otp o from parcel_secrets where parcel_id=$1', [p])).o;
  assert.match(otp, /^\d{6}$/);
  assert.equal((await call(db, 'deliver_parcel', B, p, otp, 0.7)).error, 'wrong_status');
  assert.equal((await call(db, 'pickup_parcel', C, p)).error, 'wrong_status');
  assert.equal((await call(db, 'pickup_parcel', B, p)).ok, true);
  assert.deepEqual(await refunded(db), []);
  assert.equal((await call(db, 'deliver_parcel', B, p, otp, 0.7)).ok, true);
  assert.equal((await call(db, 'deliver_parcel', B, p, otp, 0.7)).error, 'wrong_status');
  assert.deepEqual(await refunded(db), [d.id]);
  const owed = (await db.query<any>('select id, carrier_id, amount::float amount, status from carrier_payouts')).rows;
  assert.deepEqual(owed.map(o => [o.carrier_id, o.amount, o.status]), [[B, 140, 'due']]);

  await call(db, 'save_payout_account', B, 'upi', 'Cara T', 'cara@upi', null, null, 'ABCDE1234F');
  assert.equal((await call(db, 'mark_payout_paid', A, owed[0].id, 'UTR123')).ok, true);
  assert.equal((await call(db, 'mark_payout_paid', A, owed[0].id, 'UTR124')).error, 'payout_closed');
  assert.deepEqual(await one(db, 'select status, reference, paid_to from carrier_payouts'), { status: 'paid', reference: 'UTR123', paid_to: 'cara@upi' });
});

test('two carriers pay for one parcel: the first gets it, the other gets the money back', async () => {
  const { db, j } = await setup(); const p = await paid(db); const j2 = await addJourney(db, C, 5, '1111111111');
  await call(db, 'reserve_parcel', B, p, j);
  await db.query(`update parcel_requests set reserved_until = now() - interval '1 second'`);
  assert.equal((await call(db, 'reserve_parcel', C, p, j2)).ok, true);
  const late = await deposit(db, B, p, j);
  assert.equal(late.refunded, true);
  assert.equal((await deposit(db, C, p, j2)).refunded, false);
  assert.equal((await one(db, 'select carrier_id c from parcel_requests where id=$1', [p])).c, C);
  assert.deepEqual(await refunded(db), [late.id]);
});

test('guessing the OTP locks delivery', async () => {
  const { db, j } = await setup(); const p = await paid(db);
  await deposit(db, B, p, j); await call(db, 'pickup_parcel', B, p);
  await db.query(`update parcel_secrets set delivery_otp='123456'`);
  for (let i = 0; i < 5; i++) assert.equal((await call(db, 'deliver_parcel', B, p, '000000', 0.7)).error, 'wrong_otp');
  assert.equal((await call(db, 'deliver_parcel', B, p, '123456', 0.7)).error, 'otp_locked');
});

test('carrier cancellation: early refunds the deposit, within 24h keeps it', async () => {
  for (const [days, kept] of [[5, false], [0, true]] as const) {
    const { db, j } = await setup(days); const p = await paid(db); const d = await deposit(db, B, p, j);
    assert.equal((await call(db, 'cancel_parcel', A, p)).error, 'not_cancellable');
    assert.equal((await call(db, 'cancel_delivery', B, p)).deposit_kept, kept);
    assert.deepEqual(await refunded(db), kept ? [] : [d.id]);
    assert.equal((await one(db, 'select kept_at is not null k from payment_records where razorpay_order_id=$1', [d.id])).k, kept);
    assert.equal((await one(db, 'select status s from parcel_requests where id=$1', [p])).s, 'SEARCHING_CARRIER');
  }
});

test('support can reopen a no-show and refund a lost parcel', async () => {
  const { db, j } = await setup(); const p = await paid(db);
  await deposit(db, B, p, j);
  assert.equal((await call(db, 'resolve_parcel', p, 'reopen', true)).ok, true);
  assert.equal((await call(db, 'resolve_parcel', p, 'refund', true)).error, 'wrong_status');
  assert.deepEqual(await refunded(db), []);
  await deposit(db, B, p, j); await call(db, 'pickup_parcel', B, p);
  assert.equal((await call(db, 'resolve_parcel', p, 'reopen', true)).error, 'wrong_status');
  assert.equal((await call(db, 'resolve_parcel', p, 'refund', true)).ok, true);
  assert.deepEqual(await refunded(db), ['o' + p]);
  assert.equal((await one(db, 'select count(kept_at)::int n from payment_records')).n, 2);
  assert.equal((await one(db, 'select count(*)::int n from carrier_payouts')).n, 0);
});
