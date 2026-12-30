import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, addUser, addParcel, addJourney, order, call, one, wallet, as, A, B, C, type Db } from './db';

async function paid(db: Db, from?: string, to?: string) {
  const p = await addParcel(db, from, to); const o = 'o' + p;
  await order(db, A, p, o, 20000); await call(db, 'apply_captured_payment', o, 'pay' + p, 20000, 'upi');
  return p;
}
async function setup(balance = 1000, days = 5) {
  const db = await freshDb();
  await addUser(db, A, 'sender'); await addUser(db, B, 'carrier', balance); await addUser(db, C, 'carrier', 1000);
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

test('accept, pick up, deliver with OTP: collateral returns and the carrier earns 70%', async () => {
  const { db, j } = await setup(); const p = await paid(db); const j2 = await addJourney(db, C, 5, '1111111111');
  assert.equal((await call(db, 'accept_parcel', A, p, j, 300)).error, 'not_a_carrier');
  assert.equal((await call(db, 'accept_parcel', C, p, j, 300)).error, 'journey_mismatch');
  assert.equal((await call(db, 'accept_parcel', B, p, j, 300)).ok, true);
  assert.equal((await call(db, 'accept_parcel', C, p, j2, 300)).error, 'parcel_unavailable');
  assert.deepEqual(await wallet(db, B), [700, 300]);
  const p2 = await paid(db);
  assert.equal((await call(db, 'accept_parcel', B, p2, j, 300)).error, 'already_carrying');
  // A journey carrying a parcel cannot be deleted from under it.
  assert.equal((await as(db, 'authenticated', B, 'delete from train_journeys where id=$1 returning id', [j])).length, 0);
  const otp = (await one(db, 'select delivery_otp o from parcel_secrets where parcel_id=$1', [p])).o;
  assert.match(otp, /^\d{6}$/);
  assert.equal((await call(db, 'deliver_parcel', B, p, otp, 0.7)).error, 'wrong_status');
  assert.equal((await call(db, 'pickup_parcel', C, p)).error, 'wrong_status');
  assert.equal((await call(db, 'pickup_parcel', B, p)).ok, true);
  assert.equal((await call(db, 'deliver_parcel', B, p, otp, 0.7)).ok, true);
  assert.equal((await call(db, 'deliver_parcel', B, p, otp, 0.7)).error, 'wrong_status');
  assert.deepEqual(await wallet(db, B), [1140, 0]);
});

test('guessing the OTP locks delivery', async () => {
  const { db, j } = await setup(); const p = await paid(db);
  await call(db, 'accept_parcel', B, p, j, 300); await call(db, 'pickup_parcel', B, p);
  await db.query(`update parcel_secrets set delivery_otp='123456'`);
  for (let i = 0; i < 5; i++) assert.equal((await call(db, 'deliver_parcel', B, p, '000000', 0.7)).error, 'wrong_otp');
  assert.equal((await call(db, 'deliver_parcel', B, p, '123456', 0.7)).error, 'otp_locked');
});

test('carrier cancellation: early returns collateral, within 24h forfeits it', async () => {
  for (const [days, forfeited, balance] of [[5, false, 1000], [0, true, 700]] as const) {
    const { db, j } = await setup(1000, days); const p = await paid(db);
    await call(db, 'accept_parcel', B, p, j, 300);
    assert.equal((await call(db, 'cancel_parcel', A, p)).error, 'not_cancellable');
    const r = await call(db, 'cancel_delivery', B, p);
    assert.equal(r.forfeited, forfeited);
    assert.deepEqual(await wallet(db, B), [balance, 0]);
    assert.equal((await one(db, 'select status s from parcel_requests where id=$1', [p])).s, 'SEARCHING_CARRIER');
  }
});

test('no collateral, no parcel', async () => {
  const { db, j } = await setup(299); const p = await paid(db);
  assert.equal((await call(db, 'accept_parcel', B, p, j, 300)).error, 'insufficient_collateral');
});
