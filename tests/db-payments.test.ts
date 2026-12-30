import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, addUser, addParcel, addJourney, order, call, one, refunded, as, A, B } from './db';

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
  assert.deepEqual(await refunded(db), []);
});

test('paying twice, or for a deleted parcel, refunds that payment once', async () => {
  const db = await freshDb();
  await addUser(db, A, 'sender');
  const p = await addParcel(db); await order(db, A, p, 'o1', 20000); await order(db, A, p, 'o2', 20000);
  assert.equal((await call(db, 'apply_captured_payment', 'o1', 'p1', 20000, 'upi')).refunded, false);
  assert.equal((await call(db, 'apply_captured_payment', 'o2', 'p2', 20000, 'upi')).refunded, true);
  assert.equal((await call(db, 'apply_captured_payment', 'o2', 'p2', 20000, 'upi')).refunded, true);
  const q = await addParcel(db); await order(db, A, q, 'o3', 20000);
  assert.equal((await call(db, 'cancel_parcel', A, q)).ok, true);
  assert.equal((await call(db, 'apply_captured_payment', 'o3', 'p3', 20000, 'upi')).refunded, true);
  assert.deepEqual(await refunded(db), ['o2', 'o3']);
});

test('cancelling before a carrier accepts refunds the fee, once', async () => {
  const db = await freshDb();
  await addUser(db, A, 'sender'); await addUser(db, B, 'carrier'); const j = await addJourney(db);
  const p = await addParcel(db); await order(db, A, p, 'o1', 20000); await call(db, 'apply_captured_payment', 'o1', 'p1', 20000, 'upi');
  assert.equal((await call(db, 'cancel_parcel', B, p)).error, 'parcel_not_found');
  await call(db, 'reserve_parcel', B, p, j);
  assert.equal((await call(db, 'cancel_parcel', A, p)).error, 'being_accepted');
  await db.query(`update parcel_requests set reserved_until = now() - interval '1 second'`);
  assert.equal(Number((await call(db, 'cancel_parcel', A, p)).refunded), 200);
  assert.equal((await call(db, 'cancel_parcel', A, p)).error, 'not_cancellable');
  assert.deepEqual(await refunded(db), ['o1']);
});

test('refunds are handed out once, wait after a failure, and can be forced', async () => {
  const db = await freshDb();
  await addUser(db, A, 'sender');
  const p = await addParcel(db); await order(db, A, p, 'o1', 20000); await call(db, 'apply_captured_payment', 'o1', 'p1', 20000, 'upi'); await call(db, 'cancel_parcel', A, p);
  const claim = (force = false) => as<any>(db, 'service_role', '', 'select * from claim_refunds(5, $1)', [force]);
  const [first] = await claim();
  assert.deepEqual([first.razorpay_payment_id, Number(first.amount_paise), first.attempts], ['p1', 20000, 1]);
  assert.equal((await claim(true)).length, 0, 'someone is already sending it');
  await db.query(`update refunds set status = 'queued', updated_at = now()`);
  assert.equal((await claim()).length, 0, 'too soon to try again');
  assert.equal((await claim(true))[0].attempts, 2);
  await db.query(`update refunds set status = 'done'`);
  assert.equal((await claim(true)).length, 0);
});

test('quota stops at the limit', async () => {
  const db = await freshDb(); await addUser(db, A, 'sender');
  const hits = []; for (let i = 0; i < 4; i++) hits.push(await call(db, 'consume_quota', A, 'pnr', 3, '1 day'));
  assert.deepEqual(hits, [true, true, true, false]);
});
