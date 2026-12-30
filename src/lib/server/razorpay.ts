import { createHmac, timingSafeEqual } from 'node:crypto';
import { ApiError } from './errors';

export interface RazorpayPayment {
  id: string;
  order_id: string;
  status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed';
  amount: number;
  currency: string;
  method: string;
}

function keys() {
  const id = process.env.RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!id || !secret) {
    console.error('RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET is not set');
    throw new ApiError(503, 'Online payments are not available yet.');
  }
  return { id, secret };
}

export const publicKeyId = () => keys().id;

async function call<T>(path: string, body?: unknown): Promise<T> {
  const { id, secret } = keys();
  const response = await fetch(`https://api.razorpay.com/v1${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    console.error(`Razorpay ${path.split('/')[1]} failed:`, response.status, (await response.text()).slice(0, 300));
    throw new ApiError(502, 'The payment provider did not respond as expected. Please try again.');
  }
  return response.json();
}

export const createOrder = (amountPaise: number, receipt: string, notes: Record<string, string>) =>
  call<{ id: string; amount: number; currency: string }>('/orders', { amount: amountPaise, currency: 'INR', receipt, notes });

/** Returns the payment once captured, capturing it first if Razorpay only authorised it. */
export async function settle(paymentId: string): Promise<RazorpayPayment> {
  const payment = await call<RazorpayPayment>(`/payments/${encodeURIComponent(paymentId)}`);
  if (payment.status !== 'authorized') return payment;
  return call<RazorpayPayment>(`/payments/${encodeURIComponent(paymentId)}/capture`, { amount: payment.amount, currency: payment.currency });
}

function matches(payload: string, secret: string, signature: string) {
  const expected = Buffer.from(createHmac('sha256', secret).update(payload).digest('hex'));
  const actual = Buffer.from(signature);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export const isCheckoutSignature = (orderId: string, paymentId: string, signature: string) =>
  matches(`${orderId}|${paymentId}`, keys().secret, signature);

export function isWebhookSignature(rawBody: string, signature: string) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  // Without a secret nothing can be trusted, so refuse rather than skip the check.
  if (!secret) {
    console.error('RAZORPAY_WEBHOOK_SECRET is not set');
    throw new ApiError(503, 'Webhook is not configured.');
  }
  return matches(rawBody, secret, signature);
}
