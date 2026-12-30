import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, addUser, addParcel, addJourney, order, call, one, wallet, A, B } from './db';

test('a captured payment opens the parcel exactly once and tells carriers on the route', async () => {
  const db = await freshDb();
  await addUser(db, A, 'sender'); await addUser(db, B, 'carrier'); await addJourney(db);
  const p = await addParcel(db); await order(db, A, p, 'order_1', 20000);
  assert.equal((await call(db, 'apply_captured_payment', 'order_1', 'pay_1', 100, 'upi')).error, 'amount_mismatch');
  assert.equal((await call(db, 'apply_captured_payment', 'nope', 'pay_1', 20000, 'upi')).error, 'payment_not_found');
  assert.equal((await call(db, 'apply_captured_payment', 'order_1', 'pay_1', 20000, 'upi')).ok, true);
  assert.equal((await call(db, 'apply_captured_payment', 'order_1', 'pay_1', 20000, 'upi')).already_applied, true);
  const r = await one(db, 'select status, payment_status from parcel_requests where id=$1', [p]);
  assert.deepEqual(r, { status: 'SEARCHING_CARRIER', payment_status: 'SUCCESSFUL' });
  assert.equal((await one(db, 'select count(*)::int n from notifications where user_id=$1', [B])).n, 1);
  assert.deepEqual(await wallet(db, A), [0, 0]);
});

test('paying twice, or for a deleted parcel, refunds to the wallet', async () => {
  const db = await freshDb();
  await addUser(db, A, 'sender');
  const p = await addParcel(db); await order(db, A, p, 'o1', 20000); await order(db, A, p, 'o2', 20000);
  await call(db, 'apply_captured_payment', 'o1', 'p1', 20000, 'upi');
  await call(db, 'apply_captured_payment', 'o2', 'p2', 20000, 'upi');
  assert.deepEqual(await wallet(db, A), [200, 0]);
  const q = await addParcel(db); await order(db, A, q, 'o3', 20000);
  assert.equal((await call(db, 'cancel_parcel', A, q)).ok, true);
  await call(db, 'apply_captured_payment', 'o3', 'p3', 20000, 'upi');
  assert.deepEqual(await wallet(db, A), [400, 0]);
});

test('wallet: top up once, pay a parcel, cancel for a full refund', async () => {
  const db = await freshDb();
  await addUser(db, A, 'sender');
  const p = await addParcel(db);
  assert.equal((await call(db, 'pay_parcel_from_wallet', A, p)).error, 'insufficient_balance');
  await order(db, A, null, 't1', 50000);
  await call(db, 'apply_captured_payment', 't1', 'x1', 50000, 'card'); await call(db, 'apply_captured_payment', 't1', 'x1', 50000, 'card');
  assert.deepEqual(await wallet(db, A), [500, 0]);
  assert.equal((await call(db, 'pay_parcel_from_wallet', B, p)).error, 'parcel_not_found');
  assert.equal((await call(db, 'pay_parcel_from_wallet', A, p)).ok, true);
  assert.equal((await call(db, 'pay_parcel_from_wallet', A, p)).error, 'not_payable');
  assert.deepEqual(await wallet(db, A), [300, 0]);
  assert.equal(Number((await call(db, 'cancel_parcel', A, p)).refunded), 200);
  assert.equal((await call(db, 'cancel_parcel', A, p)).error, 'not_cancellable');
  assert.deepEqual(await wallet(db, A), [500, 0]);
});

test('quota stops at the limit', async () => {
  const db = await freshDb(); await addUser(db, A, 'sender');
  const hits = []; for (let i = 0; i < 4; i++) hits.push(await call(db, 'consume_quota', A, 'pnr', 3, '1 day'));
  assert.deepEqual(hits, [true, true, true, false]);
});
