import { z } from 'zod';
import { ApiError, limit, must, userRoute } from '@/lib/server/http';
import { createOrder, publicKeyId } from '@/lib/server/razorpay';
import { MAX_TOPUP, MIN_TOPUP } from '@/lib/rules';

export const dynamic = 'force-dynamic';

const Body = z.discriminatedUnion('purpose', [
  z.object({ purpose: z.literal('parcel'), parcelId: z.uuid('Parcel not found') }),
  z.object({
    purpose: z.literal('wallet_topup'),
    amount: z.number().int('Enter a whole amount').min(MIN_TOPUP, `Minimum is ₹${MIN_TOPUP}`).max(MAX_TOPUP, `Maximum is ₹${MAX_TOPUP}`),
  }),
]);

/** Starts a Razorpay checkout. Parcel amounts come from the database; money is in paise from here on. */
export const POST = userRoute(async ({ request, db, user }) => {
  const b = Body.parse(await request.json());
  const keyId = publicKeyId();
  await limit(db, user.id, 'order', 60, '1 hour');

  let paise: number;
  const parcelId = b.purpose === 'parcel' ? b.parcelId : null;
  if (b.purpose === 'parcel') {
    const parcel = must(await db.from('parcel_requests').select('estimated_fare, status').eq('id', b.parcelId).eq('sender_id', user.id).limit(1))[0];
    if (!parcel) throw new ApiError(404, 'Parcel not found.');
    if (parcel.status !== 'PENDING_PAYMENT') throw new ApiError(409, 'This parcel has already been paid for or closed.');
    paise = Math.round(Number(parcel.estimated_fare) * 100);
  } else {
    paise = b.amount * 100;
  }

  // Razorpay receipts are limited to 40 characters; a UUID is 36.
  const order = await createOrder(paise, parcelId ?? user.id, { purpose: b.purpose });
  const { error } = await db.from('payment_records').insert({
    user_id: user.id, parcel_request_id: parcelId, purpose: b.purpose, razorpay_order_id: order.id, amount_paise: paise,
  });
  if (error) throw error;
  return {
    orderId: order.id, amount: paise, currency: 'INR', keyId,
    prefill: { name: `${user.firstName} ${user.lastName}`.trim(), email: user.email, contact: user.phone ?? '' },
  };
});
