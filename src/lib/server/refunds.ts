import type { SupabaseClient } from '@supabase/supabase-js';
import { must } from './http';
import { refundInFull, type RazorpayRefund } from './razorpay';

interface Claimed { id: string; razorpay_payment_id: string; amount_paise: number; attempts: number }

/** Sends queued refunds to Razorpay. Never throws: one that fails stays queued and is tried again later. */
export async function sendRefunds(db: SupabaseClient, options: { limit?: number; force?: boolean } = {}) {
  let sent = 0;
  try {
    const claimed = must(await db.rpc('claim_refunds', { p_limit: options.limit ?? 3, p_force: options.force ?? false })) as Claimed[];
    await Promise.all(claimed.map(async c => {
      let change: Record<string, unknown>;
      try {
        const refund = await refundInFull(c.razorpay_payment_id, Number(c.amount_paise), c.attempts > 1);
        change = { status: refundStatus(refund), razorpay_refund_id: refund.id, last_error: null };
        sent++;
      } catch (error) {
        change = { status: 'queued', last_error: error instanceof Error ? error.message.slice(0, 200) : 'Unknown error' };
      }
      const { error } = await db.from('refunds').update({ ...change, updated_at: new Date().toISOString() }).eq('id', c.id);
      if (error) console.error('Refund status not saved:', c.id, error);
    }));
  } catch (error) {
    console.error('Refunds could not be sent:', error);
  }
  return sent;
}

export const refundStatus = (refund: RazorpayRefund) => ({ pending: 'sent', processed: 'done', failed: 'failed' })[refund.status] ?? 'sent';
