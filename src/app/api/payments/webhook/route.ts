import { ApiError, must, publicRoute } from '@/lib/server/http';
import { getAdmin } from '@/lib/server/admin';
import { refundStatus, sendRefunds } from '@/lib/server/refunds';
import { isWebhookSignature, settle, type RazorpayPayment, type RazorpayRefund } from '@/lib/server/razorpay';

export const dynamic = 'force-dynamic';

/** Razorpay webhook. Safe to receive the same event many times. */
export const POST = publicRoute(async request => {
  const raw = await request.text();
  if (!isWebhookSignature(raw, request.headers.get('x-razorpay-signature') ?? '')) throw new ApiError(400, 'Invalid signature.');
  const event = JSON.parse(raw);
  const refund = event.payload?.refund?.entity as RazorpayRefund | undefined;
  if (refund && /^refund\.(processed|failed)$/.test(event.event)) {
    // "done" is final, so a late or repeated event cannot undo it.
    const { error } = await getAdmin().from('refunds')
      .update({ status: refundStatus(refund), updated_at: new Date().toISOString() })
      .eq('razorpay_refund_id', refund.id).in('status', ['sending', 'sent', 'failed']);
    if (error) throw error;
    return { received: true };
  }
  let payment = event.payload?.payment?.entity as RazorpayPayment | undefined;
  if (!payment?.order_id) return { received: true };
  const db = getAdmin();

  if (event.event === 'payment.failed') {
    // The customer may retry the same order, so a later capture still wins.
    const { error } = await db.from('payment_records').update({ status: 'failed', updated_at: new Date().toISOString() })
      .eq('razorpay_order_id', payment.order_id).eq('status', 'created');
    if (error) throw error;
  } else if (event.event === 'payment.authorized' || event.event === 'payment.captured') {
    const known = must(await db.from('payment_records').select('id').eq('razorpay_order_id', payment.order_id).limit(1));
    if (!known.length) return { received: true }; // an order from another app on the same Razorpay account
    if (event.event === 'payment.authorized') payment = await settle(payment.id);
    if (payment.status === 'captured') {
      const result = must(await db.rpc('apply_captured_payment', {
        p_order_id: payment.order_id, p_payment_id: payment.id, p_amount_paise: payment.amount, p_method: payment.method,
      })) as { ok: boolean; error?: string };
      await sendRefunds(db);
      if (!result.ok) console.error('Webhook payment not applied:', payment.order_id, result.error);
    }
  }
  return { received: true };
});
