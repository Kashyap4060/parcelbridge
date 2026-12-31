import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { freshDb, one, type Db } from './db';
import { startSupabase, SERVICE, ANON } from './fake-supabase';
import { HOOK, SECRET, bookings, install, refunds, sign } from './providers.mjs';

type Handler = (request: NextRequest, segment: { params: Record<string, string> }) => Promise<Response>;
let db: Db;
let supabase: Awaited<ReturnType<typeof startSupabase>>;
const routes: Record<string, Handler> = {};
const people: Record<string, { id: string; token: string }> = {};
const log = console.error;

async function call(route: string, as: string | null, body?: unknown, params: Record<string, string> = {}, headers: Record<string, string> = {}) {
  const [method] = route.split(' ');
  const request = new NextRequest('http://app.test/', {
    method, headers: { ...(as ? { authorization: `Bearer ${people[as]?.token ?? as}` } : {}), ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  const response = await routes[route](request, { params });
  return { status: response.status, body: await response.json() };
}

async function person(name: string, role: string) {
  const response = await fetch(`${supabase.url}/auth/v1/signup`, { method: 'POST', body: JSON.stringify({ email: `${name}@x.test`, password: 'password1', data: { first_name: name, last_name: 'T', phone: '9876543210', role } }) });
  const data = await response.json();
  people[name] = { id: data.user.id, token: data.access_token };
}

before(async () => {
  console.error = () => undefined; // expected provider failures are noisy
  db = await freshDb();
  install();
  supabase = await startSupabase(db);
  process.env.NEXT_PUBLIC_SUPABASE_URL = supabase.url;
  process.env.SUPABASE_SERVICE_ROLE_KEY = SERVICE;
  const load = async (path: string, ...methods: string[]) => {
    const loaded = await import(`../src/app/api/${path}/route.ts`);
    for (const m of methods) routes[`${m} ${path}`] = loaded[m];
  };
  await Promise.all([
    load('parcel-requests', 'POST'), load('parcels/available', 'GET'), load('parcels/[id]', 'GET'), load('parcels/[id]/[action]', 'POST'),
    load('journeys/create', 'POST'), load('journeys/[journeyId]', 'GET'), load('pnr/[pnr]', 'GET'), load('payments/orders', 'POST'),
    load('payments/verify', 'POST'), load('payments/webhook', 'POST'), load('aadhaar/generate-otp', 'POST'), load('aadhaar/verify-otp', 'POST'),
    load('admin/aadhaar', 'GET', 'PATCH'), load('health', 'GET'), load('payments', 'GET'), load('payout-account', 'GET', 'PUT'), load('admin/payments', 'GET', 'POST'), load('contact', 'POST'), load('admin/messages', 'GET', 'PATCH'),
  ]);
  await person('sam', 'sender'); await person('cara', 'carrier'); await person('eve', 'carrier');
});
after(() => { console.error = log; supabase.close(); });

const today = () => one(db, 'select ist_today()::text t, (ist_today() + 5)::text d').then(r => r.d as string);
const draft = async () => ({ pickupStationCode: 'bbb', dropStationCode: 'CCC', weight: 2, length: 10, width: 20, height: 5, parcelType: 'Books', receiverName: 'Ravi K', receiverPhone: '+91 98765 00000', preferredDate: await today() });
const action = (id: string, name: string, as: string, body: unknown = {}) => call('POST parcels/[id]/[action]', as, body, { id, action: name });
const checkout = (order: string, status = 'captured') => ({ razorpay_order_id: order, razorpay_payment_id: `pay_${status}_${order}`, razorpay_signature: sign(`${order}|pay_${status}_${order}`, SECRET) });

test('every user route refuses callers without a valid token', async () => {
  for (const route of Object.keys(routes).filter(r => !/webhook|health|POST contact/.test(r))) {
    assert.equal((await call(route, null, route.startsWith('GET') ? undefined : {})).status, 401, route);
    assert.equal((await call(route, 'made.up.token', route.startsWith('GET') ? undefined : {})).status, 401, route);
    assert.equal((await call(route, ANON, route.startsWith('GET') ? undefined : {})).status, 401, `${route} with the anon key`);
  }
});

test('creating a parcel validates input and prices it on the server', async () => {
  const ok = await call('POST parcel-requests', 'sam', { ...(await draft()), estimated_fare: 1, amount: 1 });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.amount, 50 + 4 + 35 + 75); // base + weight + size + 150 km
  const row = await one(db, 'select sender_id, receiver_phone, status from parcel_requests where id=$1', [ok.body.id]);
  assert.deepEqual(row, { sender_id: people.sam.id, receiver_phone: '9876500000', status: 'PENDING_PAYMENT' });
  for (const bad of [{ dropStationCode: 'BBB' }, { dropStationCode: 'ZZZ' }, { weight: 51 }, { weight: -1 }, { receiverPhone: '12345' }, { preferredDate: '2020-01-01' }, { preferredDate: 'soon' }]) {
    assert.equal((await call('POST parcel-requests', 'sam', { ...(await draft()), ...bad })).status, 400, JSON.stringify(bad));
  }
  assert.equal((await call('POST parcel-requests', 'cara', await draft())).status, 403);
  assert.equal((await call('POST parcel-requests', 'sam', '{oops')).status, 400);
});

test('payments: forged, foreign and incomplete payments are refused', async () => {
  const { body: parcel } = await call('POST parcel-requests', 'sam', await draft());
  assert.equal((await call('POST payments/orders', 'eve', { purpose: 'parcel', parcelId: parcel.id })).status, 404);
  const { body: order } = await call('POST payments/orders', 'sam', { purpose: 'parcel', parcelId: parcel.id, amount: 1 });
  assert.equal(order.amount, parcel.amount * 100);
  const good = checkout(order.orderId);
  assert.equal((await call('POST payments/verify', 'sam', { ...good, razorpay_signature: 'f'.repeat(64) })).status, 400);
  assert.equal((await call('POST payments/verify', 'eve', good)).status, 404);
  assert.equal((await call('POST payments/verify', 'sam', checkout(order.orderId, 'failed'))).status, 409);
  assert.equal((await one(db, 'select status s from parcel_requests where id=$1', [parcel.id])).s, 'PENDING_PAYMENT');
  assert.equal((await call('POST payments/verify', 'sam', good)).status, 200);
  assert.equal((await one(db, 'select status s from parcel_requests where id=$1', [parcel.id])).s, 'SEARCHING_CARRIER');
  assert.equal((await action(parcel.id, 'cancel', 'sam')).body.refunded, parcel.amount);
  assert.equal(refunds.get(good.razorpay_payment_id)?.amount, parcel.amount * 100, 'refunded to the original payment');
  assert.equal((await call('GET payments', 'sam')).body.payments[0].refund, 'refunding');
});

test('webhook: signed events only, applied once, unknown orders ignored', async () => {
  const hook = (event: unknown, signature?: string) => {
    const raw = JSON.stringify(event);
    return call('POST payments/webhook', null, raw, {}, { 'x-razorpay-signature': signature ?? sign(raw, HOOK) });
  };
  const { body: parcel } = await call('POST parcel-requests', 'sam', await draft());
  const { body: order } = await call('POST payments/orders', 'sam', { purpose: 'parcel', parcelId: parcel.id });
  const event = (name: string, status: string, id = order.orderId) => ({ event: name, payload: { payment: { entity: { id: `pay_${status}_${id}`, order_id: id, status, amount: order.amount, currency: 'INR', method: 'upi' } } } });
  const status = async () => (await one(db, 'select status s from parcel_requests where id=$1', [parcel.id])).s;
  assert.equal((await hook(event('payment.captured', 'captured'), 'bad')).status, 400);
  assert.equal((await hook(event('payment.failed', 'failed'))).status, 200);
  assert.equal(await status(), 'PENDING_PAYMENT');
  assert.equal((await hook(event('payment.authorized', 'authorized'))).status, 200);
  assert.equal((await hook(event('payment.captured', 'authorized'))).status, 200);
  assert.equal((await call('POST payments/verify', 'sam', checkout(order.orderId))).body.refunded, false);
  assert.equal(await status(), 'SEARCHING_CARRIER');

  await action(parcel.id, 'cancel', 'sam');
  const refund = refunds.get(`pay_authorized_${order.orderId}`);
  const mine = async () => (await call('GET payments', 'sam')).body.payments.find((p: any) => p.parcelId === parcel.id).refund;
  assert.equal(await mine(), 'refunding');
  assert.equal((await hook({ event: 'refund.processed', payload: { refund: { entity: { ...refund, status: 'processed' } } } })).status, 200);
  assert.equal((await hook({ event: 'refund.failed', payload: { refund: { entity: { ...refund, status: 'failed' } } } })).status, 200);
  assert.equal(await mine(), 'refunded', 'a late event cannot undo a finished refund');
  assert.equal((await hook(event('payment.captured', 'captured', 'order_elsewhere'))).status, 200);
  delete process.env.RAZORPAY_WEBHOOK_SECRET;
  assert.equal((await hook(event('payment.captured', 'captured'))).status, 503);
  process.env.RAZORPAY_WEBHOOK_SECRET = HOOK;
});

test('the whole journey: PNR, verification, accept, pickup, code, payout', async () => {
  const date = await today();
  const [y, m, d] = date.split('-').map(Number);
  const month = new Date(Date.UTC(y, m - 1, d)).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
  bookings.set('1234567890', { trainNumber: '12951', trainName: 'TEST EXP', dateOfJourney: `${month} ${d}, ${y} 10:30:00 PM`, boardingPoint: 'AAA', reservationUpto: 'DDD', journeyClass: '3A', passengerList: [{ bookingCoachId: 'B1', bookingBerthNo: 7 }] });

  const pnr = await call('GET pnr/[pnr]', 'cara', undefined, { pnr: '1234567890' });
  assert.equal(pnr.body.departureTime, '22:30'); assert.equal(pnr.body.departureDate, date); assert.equal(pnr.body.coachType, '3A');
  assert.equal((await call('GET pnr/[pnr]', 'cara', undefined, { pnr: '9999999999' })).status, 404);
  const journey = { pnr: '1234567890', trainNumber: '12951', fromCode: 'AAA', toCode: 'DDD', departureDate: date, departureTime: '22:30', arrivalDate: '', arrivalTime: '' };
  const added = await call('POST journeys/create', 'cara', journey);
  assert.equal(added.status, 200); assert.equal(added.body.verified, true);
  assert.equal((await call('POST journeys/create', 'eve', journey)).status, 409);
  assert.equal((await call('POST journeys/create', 'eve', { ...journey, pnr: '5555555555' })).body.verified, false);

  const { body: parcel } = await call('POST parcel-requests', 'sam', await draft());
  const { body: fee } = await call('POST payments/orders', 'sam', { purpose: 'parcel', parcelId: parcel.id });
  await call('POST payments/verify', 'sam', checkout(fee.orderId));
  const list = (await call('GET parcels/available', 'cara')).body.parcels;
  const match = list.find((p: any) => p.parcel_id === parcel.id);
  assert.ok(match); assert.ok(!JSON.stringify(list).includes('9876500000'), 'receiver phone must stay private');

  const accept = (as = 'cara') => call('POST payments/orders', as, { purpose: 'deposit', parcelId: parcel.id, journeyId: match.journey_id, amount: 1 });
  assert.equal((await action(parcel.id, 'accept', 'cara', { journeyId: match.journey_id })).status, 404, 'no way to accept without paying');
  assert.equal((await accept('sam')).status, 403);
  assert.match((await accept()).body.error, /Aadhaar/);
  const { body: otp } = await call('POST aadhaar/generate-otp', 'cara', { aadhaarNumber: '123456789012' });
  assert.equal((await call('POST aadhaar/verify-otp', 'eve', { requestId: otp.requestId, otp: '123456' })).status, 404);
  assert.equal((await call('POST aadhaar/verify-otp', 'cara', { requestId: otp.requestId, otp: '000000' })).status, 400);
  assert.equal((await call('POST aadhaar/verify-otp', 'cara', { requestId: otp.requestId, otp: '123456' })).status, 200);
  assert.match((await accept()).body.error, /payout details/);
  const details = { method: 'bank', accountName: 'Cara T', pan: 'abcde1234f', accountNumber: '123456789012', ifsc: 'hdfc0001234' };
  for (const bad of [{ pan: '123' }, { ifsc: 'X' }, { accountNumber: '12' }, { method: 'upi', upiId: 'nope' }]) assert.equal((await call('PUT payout-account', 'cara', { ...details, ...bad })).status, 400, JSON.stringify(bad));
  assert.equal((await call('PUT payout-account', 'cara', details)).status, 200);
  assert.deepEqual((await call('GET payout-account', 'cara')).body.account, { method: 'bank', name: 'Cara T', target: 'HDFC0001234 ••••9012', pan: '••••234F' });
  assert.equal((await call('GET payout-account', 'eve')).body.account, null);
  const held = await accept();
  assert.equal(held.body.amount, 30000);
  const paidDeposit = checkout(held.body.orderId);
  // The browser and the webhook may report the same payment at the same moment.
  assert.deepEqual((await Promise.all([1, 2].map(() => call('POST payments/verify', 'cara', paidDeposit)))).map(r => [r.status, r.body.refunded]), [[200, false], [200, false]]);
  assert.equal((await accept()).status, 409);

  const view = (as: string) => call('GET parcels/[id]', as, undefined, { id: parcel.id });
  const sender = (await view('sam')).body;
  assert.match(sender.deliveryCode, /^\d{6}$/); assert.equal(sender.journey.pnr, undefined); assert.equal(sender.contact.phone, '9876543210');
  assert.equal((await view('cara')).body.deliveryCode, null);
  assert.equal((await view('eve')).status, 404);
  assert.equal((await call('GET journeys/[journeyId]', 'sam', undefined, { journeyId: match.journey_id })).body.journey.pnr, null);
  assert.equal((await call('GET journeys/[journeyId]', 'cara', undefined, { journeyId: match.journey_id })).body.route.length, 4);
  assert.equal((await call('GET journeys/[journeyId]', 'eve', undefined, { journeyId: match.journey_id })).status, 404);

  assert.equal((await action(parcel.id, 'pickup', 'eve')).status, 409);
  assert.equal((await action(parcel.id, 'pickup', 'cara')).status, 200);
  assert.equal((await action(parcel.id, 'deliver', 'cara', { code: sender.deliveryCode === '000000' ? '111111' : '000000' })).status, 400);
  assert.equal((await action(parcel.id, 'deliver', 'cara', { code: sender.deliveryCode })).status, 200);
  assert.equal(refunds.get(paidDeposit.razorpay_payment_id)?.amount, 30000, 'deposit refunded');
  const money = (await call('GET payments', 'cara')).body;
  assert.equal(money.payments[0].refund, 'refunding');
  assert.deepEqual(money.earnings.map((e: any) => [e.amount, e.paid]), [[Math.round(parcel.amount * 70) / 100, false]]);
});

test('admin routes are for admins', async () => {
  assert.equal((await call('GET admin/aadhaar', 'sam')).status, 403);
  await db.query('update user_profiles set is_admin = true where id = $1', [people.sam.id]);
  assert.equal((await call('GET admin/aadhaar', 'sam')).body.users.length, 3);
  assert.equal((await call('PATCH admin/aadhaar', 'sam', { userId: people.eve.id, verified: true })).status, 200);
  assert.equal((await one(db, 'select is_aadhaar_verified v from user_profiles where id=$1', [people.eve.id])).v, true);

  assert.equal((await call('GET admin/payments', 'cara')).status, 403);
  assert.equal((await call('POST admin/payments', 'cara', { action: 'retry-refunds' })).status, 403);
  const [due] = (await call('GET admin/payments', 'sam')).body.payouts;
  assert.equal(due.account.account_number, '123456789012');
  assert.equal((await call('POST admin/payments', 'sam', { action: 'paid', payoutId: due.id, reference: '' })).status, 400);
  assert.equal((await call('POST admin/payments', 'sam', { action: 'paid', payoutId: due.id, reference: 'UTR12345' })).status, 200);
  assert.equal((await call('POST admin/payments', 'sam', { action: 'paid', payoutId: due.id, reference: 'UTR12345' })).status, 409);
  const [earning] = (await call('GET payments', 'cara')).body.earnings;
  assert.deepEqual([earning.paid, earning.reference], [true, 'UTR12345']);
});

test('a refund Razorpay refuses is kept, shown to admins and sent once later', async () => {
  const { body: parcel } = await call('POST parcel-requests', 'sam', await draft());
  const { body: order } = await call('POST payments/orders', 'sam', { purpose: 'parcel', parcelId: parcel.id });
  const done = checkout(order.orderId); await call('POST payments/verify', 'sam', done);
  (globalThis as any).__refundsDown = true;
  assert.equal((await action(parcel.id, 'cancel', 'sam')).status, 200);
  assert.equal(refunds.has(done.razorpay_payment_id), false);
  assert.equal((await call('GET admin/payments', 'sam')).body.refunds.length, 1);
  (globalThis as any).__refundsDown = false;
  // Pretend an earlier try reached Razorpay but we never heard back.
  refunds.set(done.razorpay_payment_id, { id: 'rfnd_early', payment_id: done.razorpay_payment_id, amount: order.amount, status: 'processed' });
  assert.equal((await call('POST admin/payments', 'sam', { action: 'retry-refunds' })).body.sent, 1);
  assert.equal((await call('GET admin/payments', 'sam')).body.refunds.length, 0);
  assert.equal(refunds.get(done.razorpay_payment_id)?.id, 'rfnd_early');
});

test('contact messages are checked, limited and readable only by admins', async () => {
  const good = { name: ' Asha ', email: ' Asha@X.test ', subject: 'Complaint', message: 'Where is <b>my</b> parcel?' };
  const send = (body: object) => call('POST contact', null, body);
  for (const bad of [{ name: ' ' }, { email: 'nope' }, { subject: 'Spam' }, { message: '' }, { message: 'x'.repeat(3001) }]) assert.equal((await send({ ...good, ...bad })).status, 400, JSON.stringify(bad).slice(0, 40));
  assert.equal((await send({ ...good, website: 'http://spam' })).status, 200);
  assert.equal((await one(db, 'select count(*)::int n from contact_messages')).n, 0, 'bots are ignored');
  for (let i = 0; i < 10; i++) assert.equal((await send(good)).status, 200);
  assert.equal((await send(good)).status, 429);

  await db.query('update user_profiles set is_admin = (id = $1)', [people.sam.id]);
  assert.equal((await call('GET admin/messages', 'cara')).status, 403);
  const { messages } = (await call('GET admin/messages', 'sam')).body;
  assert.equal(messages.length, 10);
  assert.deepEqual([messages[0].name, messages[0].email, messages[0].message, 'sender_hash' in messages[0]], ['Asha', 'asha@x.test', good.message, false]);
  assert.equal((await call('PATCH admin/messages', 'cara', { id: messages[0].id, handled: true })).status, 403);
  assert.equal((await call('PATCH admin/messages', 'sam', { id: messages[0].id, handled: true })).status, 200);
  assert.equal((await one(db, 'select count(handled_at)::int n from contact_messages')).n, 1);
});

test('missing provider keys give a clear 503, not a crash', async () => {
  const { RAZORPAY_KEY_SECRET, RAPIDAPI_KEY } = process.env;
  delete process.env.RAZORPAY_KEY_SECRET; delete process.env.RAPIDAPI_KEY;
  assert.equal((await call('POST payments/orders', 'sam', { purpose: 'parcel', parcelId: people.sam.id })).status, 503);
  assert.equal((await call('GET pnr/[pnr]', 'cara', undefined, { pnr: '1234567890' })).status, 503);
  const health = await call('GET health', null);
  assert.equal(health.status, 200); assert.equal(health.body.payments, false); assert.equal(health.body.database, true);
  Object.assign(process.env, { RAZORPAY_KEY_SECRET, RAPIDAPI_KEY });
});
