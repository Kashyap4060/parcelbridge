// Stand-ins for Razorpay, the PNR service and QuickeKYC. No test ever contacts the real ones.
import { createHmac } from 'node:crypto';

export const SECRET = 'rzp-secret';
export const HOOK = 'hook-secret';
const orders = globalThis.__orders ??= new Map();
/** Refunds made, by payment id. */
export const refunds = globalThis.__refunds ??= new Map();
const real = globalThis.fetch;

/** A payment id is "pay_<status>_<order id>", so tests choose the outcome. */
function payment(id) {
  const [, status, order] = id.match(/^pay_(captured|authorized|failed)_(.+)$/) ?? [];
  return { id, order_id: order, status, amount: orders.get(order), currency: 'INR', method: 'upi' };
}
export const sign = (text, secret) => createHmac('sha256', secret).update(text).digest('hex');
export const bookings = globalThis.__bookings ??= new Map();

export function install() {
  Object.assign(process.env, { RAZORPAY_KEY_ID: 'rzp_test', RAZORPAY_KEY_SECRET: SECRET, RAZORPAY_WEBHOOK_SECRET: HOOK, RAPIDAPI_KEY: 'k', QUICKEKYC_API_KEY_SANDBOX: 'k', QUICKEKYC_API_KEY_PRODUCTION: 'k' });
  globalThis.fetch = async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input.url ?? input.href);
    const body = init?.body && typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
    if (url.hostname === 'api.razorpay.com') {
      if (url.pathname === '/v1/orders') {
        if (body.receipt.length > 40) return Response.json({ error: 'receipt too long' }, { status: 400 });
        const id = `order_${orders.size + 1}`;
        orders.set(id, body.amount);
        return Response.json({ id, amount: body.amount, currency: 'INR' });
      }
      const id = url.pathname.split('/')[3];
      if (url.pathname.endsWith('/refunds')) return Response.json({ items: refunds.has(id) ? [refunds.get(id)] : [] });
      if (url.pathname.endsWith('/refund')) {
        if (globalThis.__refundsDown) return Response.json({ error: { description: 'not enough balance' } }, { status: 400 });
        if (refunds.has(id)) return Response.json({ error: { description: 'fully refunded already' } }, { status: 400 });
        refunds.set(id, { id: `rfnd_${refunds.size + 1}`, payment_id: id, amount: body.amount, status: 'pending' });
        return Response.json(refunds.get(id));
      }
      return Response.json(url.pathname.endsWith('/capture') ? { ...payment(id), status: 'captured' } : payment(id));
    }
    if (url.hostname.endsWith('rapidapi.com')) {
      const data = bookings.get(url.pathname.split('/').pop());
      return Response.json(data ? { success: true, data } : { success: false });
    }
    if (url.hostname === 'api.quickekyc.com') {
      if (url.pathname.endsWith('generate-otp')) return Response.json({ status: 'success', request_id: 4242, data: { otp_sent: true } });
      return Response.json(body.otp === '123456' ? { status: 'success', data: { aadhaar_data: { full_name: 'Test Carrier' } } } : { status: 'error', message: 'bad otp', data: {} });
    }
    return real(input, init);
  };
}
