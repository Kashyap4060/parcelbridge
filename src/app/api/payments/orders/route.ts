import { z } from 'zod';
import { ApiError, limit, must, operate, requireRole, userRoute } from '@/lib/server/http';
import { createOrder, publicKeyId } from '@/lib/server/razorpay';
import { DEPOSIT } from '@/lib/rules';

export const dynamic = 'force-dynamic';

const Body = z.discriminatedUnion('purpose', [
  z.object({ purpose: z.literal('parcel'), parcelId: z.uuid('Parcel not found') }),
  z.object({ purpose: z.literal('deposit'), parcelId: z.uuid('Parcel not found'), journeyId: z.uuid('Choose a journey') }),
]);

/** Starts a Razorpay checkout: the sender's fee, or the deposit that accepts a parcel. Amounts never come from the browser. */
export const POST = userRoute(async ({ request, db, user }) => {
  const b = Body.parse(await request.json());
  const keyId = publicKeyId();
  await limit(db, user.id, 'order', 60, '1 hour');

  let paise: number;
  if (b.purpose === 'parcel') {
    const parcel = must(await db.from('parcel_requests').select('estimated_fare, status').eq('id', b.parcelId).eq('sender_id', user.id).limit(1))[0];
    if (!parcel) throw new ApiError(404, 'Parcel not found.');
    if (parcel.status !== 'PENDING_PAYMENT') throw new ApiError(409, 'This parcel has already been paid for or closed.');
    paise = Math.round(Number(parcel.estimated_fare) * 100);
  } else {
    requireRole(user, 'carrier');
    const profile = must(await db.from('user_profiles').select('is_aadhaar_verified, payout_ready').eq('id', user.id).single());
    if (!profile.is_aadhaar_verified) throw new ApiError(403, 'Verify your Aadhaar before accepting parcels.');
    if (!profile.payout_ready) throw new ApiError(403, 'Add your payout details before accepting parcels.');
    await limit(db, user.id, 'reserve', 15, '1 hour'); // stops one carrier from holding parcels without paying
    await operate(db, 'reserve_parcel', { p_carrier: user.id, p_parcel: b.parcelId, p_journey: b.journeyId });
    paise = DEPOSIT * 100;
  }

  const order = await createOrder(paise, b.parcelId, { purpose: b.purpose });
  const { error } = await db.from('payment_records').insert({
    user_id: user.id, parcel_request_id: b.parcelId, journey_id: b.purpose === 'deposit' ? b.journeyId : null,
    purpose: b.purpose, razorpay_order_id: order.id, amount_paise: paise,
  });
  if (error) throw error;
  return {
    orderId: order.id, amount: paise, currency: 'INR', keyId,
    prefill: { name: `${user.firstName} ${user.lastName}`.trim(), email: user.email, contact: user.phone ?? '' },
  };
});
