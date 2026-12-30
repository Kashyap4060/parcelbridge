import { api } from './api';

interface Order { orderId: string; amount: number; currency: string; keyId: string; prefill: { name: string; email: string; contact: string } }
interface CheckoutResponse { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }
interface RazorpayInstance { open(): void }
declare global {
  interface Window { Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance }
}

let script: Promise<void> | undefined;
function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve();
  script ??= new Promise<void>((resolve, reject) => {
    const el = document.createElement('script');
    el.src = 'https://checkout.razorpay.com/v1/checkout.js';
    el.onload = () => resolve();
    el.onerror = () => {
      script = undefined; // allow another try
      el.remove();
      reject(new Error('Could not load the payment window. Turn off any ad blocker and try again.'));
    };
    document.body.appendChild(el);
  });
  return script;
}

export type Purchase = { purpose: 'parcel'; parcelId: string } | { purpose: 'wallet_topup'; amount: number };

/** Opens Razorpay. "pending" means money may have moved but is not confirmed yet; the webhook will finish it. */
export async function pay(purchase: Purchase): Promise<'paid' | 'cancelled' | 'pending'> {
  const [order] = await Promise.all([api<Order>('/api/payments/orders', { body: purchase }), loadRazorpay()]);
  return new Promise(resolve => {
    new window.Razorpay!({
      key: order.keyId, order_id: order.orderId, amount: order.amount, currency: order.currency, prefill: order.prefill,
      name: 'Parcel Bridge', description: purchase.purpose === 'parcel' ? 'Parcel delivery fee' : 'Wallet top-up',
      theme: { color: '#2563eb' },
      modal: { ondismiss: () => resolve('cancelled') },
      handler: async (response: CheckoutResponse) => {
        try {
          await api('/api/payments/verify', { body: response });
          resolve('paid');
        } catch {
          resolve('pending');
        }
      },
    }).open();
  });
}
