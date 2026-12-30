import { z } from 'zod';
import { ApiError, must, operate, userRoute } from '@/lib/server/http';
import { sendRefunds } from '@/lib/server/refunds';
import { isCheckoutSignature, settle } from '@/lib/server/razorpay';

export const dynamic = 'force-dynamic';

const Body = z.object({
  razorpay_order_id: z.string().min(1).max(60),
  razorpay_payment_id: z.string().min(1).max(60),
  razorpay_signature: z.string().min(1).max(200),
});

/** Called when checkout closes successfully. The webhook does the same if the browser never gets here. */
export const POST = userRoute(async ({ request, db, user }) => {
  const b = Body.parse(await request.json());
  if (!isCheckoutSignature(b.razorpay_order_id, b.razorpay_payment_id, b.razorpay_signature)) {
    throw new ApiError(400, 'Payment could not be verified.');
  }
  const record = must(await db.from('payment_records').select('id').eq('razorpay_order_id', b.razorpay_order_id).eq('user_id', user.id).limit(1))[0];
  if (!record) throw new ApiError(404, 'Payment not found.');
  const payment = await settle(b.razorpay_payment_id);
  if (payment.order_id !== b.razorpay_order_id || payment.status !== 'captured') {
    throw new ApiError(409, 'The payment has not completed yet. It will update automatically once it does.');
  }
  const result = await operate(db, 'apply_captured_payment', {
    p_order_id: payment.order_id, p_payment_id: payment.id, p_amount_paise: payment.amount, p_method: payment.method,
  });
  if (result.refunded) await sendRefunds(db);
  return result;
});
