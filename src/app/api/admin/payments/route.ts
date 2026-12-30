import { z } from 'zod';
import { must, operate, requireAdmin, userRoute } from '@/lib/server/http';
import { sendRefunds } from '@/lib/server/refunds';

export const dynamic = 'force-dynamic';

export const GET = userRoute(async ({ db, user }) => {
  requireAdmin(user);
  const [due, refunds, active] = await Promise.all([
    db.from('carrier_payouts').select('id, parcel_id, carrier_id, amount, created_at').eq('status', 'due').order('created_at').limit(200),
    db.from('refunds').select('id, reason, status, attempts, last_error, created_at').in('status', ['queued', 'sending', 'failed']).order('created_at').limit(200),
    db.from('parcel_requests').select('id, status, pickup_station, drop_station, carrier_id, matched_journey_id').in('status', ['ACCEPTED', 'IN_TRANSIT']).order('accepted_at').limit(200),
  ]);
  const payouts = must(due), parcels = must(active);
  const carriers = [...new Set([...payouts, ...parcels].map(x => x.carrier_id as string))];
  const journeys = parcels.map(p => p.matched_journey_id as string).filter(Boolean);
  const [people, accounts, trips] = await Promise.all([
    carriers.length ? db.from('user_profiles').select('id, first_name, last_name, phone_number').in('id', carriers).then(must) : [],
    payouts.length ? db.from('payout_accounts').select('user_id, method, account_name, upi_id, account_number, ifsc, pan').in('user_id', carriers).then(must) : [],
    journeys.length ? db.from('train_journeys').select('id, train_number, journey_date').in('id', journeys).then(must) : [],
  ]);
  const carrier = (id: string) => {
    const p = people.find(x => x.id === id);
    return { name: p ? `${p.first_name} ${p.last_name}`.trim() : '', phone: p?.phone_number ?? null };
  };
  return {
    payouts: payouts.map(p => ({ id: p.id, parcelId: p.parcel_id, amount: Number(p.amount), at: p.created_at, carrier: carrier(p.carrier_id), account: accounts.find(a => a.user_id === p.carrier_id) ?? null })),
    refunds: must(refunds),
    parcels: parcels.map(p => ({ id: p.id, status: p.status, route: `${p.pickup_station} → ${p.drop_station}`, carrier: carrier(p.carrier_id), journey: trips.find(t => t.id === p.matched_journey_id) ?? null })),
  };
});

const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('paid'), payoutId: z.uuid(), reference: z.string().trim().min(4, 'Enter the bank or UPI reference').max(60) }),
  z.object({ action: z.literal('retry-refunds') }),
  z.object({ action: z.literal('resolve'), parcelId: z.uuid(), outcome: z.enum(['reopen', 'refund']), keepDeposit: z.boolean() }),
]);

export const POST = userRoute(async ({ request, db, user }) => {
  requireAdmin(user);
  const b = Body.parse(await request.json());
  if (b.action === 'retry-refunds') return { sent: await sendRefunds(db, { limit: 20, force: true }) };
  console.log(`Admin ${user.id}:`, JSON.stringify(b));
  if (b.action === 'paid') return operate(db, 'mark_payout_paid', { p_admin: user.id, p_payout: b.payoutId, p_reference: b.reference });
  const result = await operate(db, 'resolve_parcel', { p_parcel: b.parcelId, p_outcome: b.outcome, p_keep_deposit: b.keepDeposit });
  await sendRefunds(db);
  return result;
});
