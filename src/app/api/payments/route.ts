import { must, userRoute } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

/** Everything the caller has paid, been refunded, or earned. */
export const GET = userRoute(async ({ db, user }) => {
  const [paid, earned] = await Promise.all([
    db.from('payment_records').select('id, purpose, amount_paise, kept_at, parcel_request_id, created_at')
      .eq('user_id', user.id).eq('status', 'captured').order('created_at', { ascending: false }).limit(100),
    db.from('carrier_payouts').select('id, parcel_id, amount, status, reference, paid_at, created_at')
      .eq('carrier_id', user.id).order('created_at', { ascending: false }).limit(100),
  ]);
  const payments = must(paid);
  const refunds = payments.length ? must(await db.from('refunds').select('payment_id, status').in('payment_id', payments.map(p => p.id))) : [];
  const statusOf = new Map(refunds.map(r => [r.payment_id, r.status]));
  return {
    payments: payments.map(p => ({
      id: p.id, purpose: p.purpose, amount: Number(p.amount_paise) / 100, parcelId: p.parcel_request_id, at: p.created_at,
      refund: statusOf.has(p.id) ? (statusOf.get(p.id) === 'done' ? 'refunded' : 'refunding') : p.kept_at ? 'kept' : null,
    })),
    earnings: must(earned).map(e => ({ id: e.id, parcelId: e.parcel_id, amount: Number(e.amount), paid: e.status === 'paid', reference: e.reference, at: e.paid_at ?? e.created_at })),
  };
});
