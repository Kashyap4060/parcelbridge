import { z } from 'zod';
import { limit, must, userRoute } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

const upper = (pattern: RegExp, message: string) => z.string().trim().toUpperCase().regex(pattern, message);
const common = {
  accountName: z.string().trim().min(2, 'Enter the account holder name').max(100),
  pan: upper(/^[A-Z]{5}\d{4}[A-Z]$/, 'Enter a valid PAN, such as ABCDE1234F'),
};
const Body = z.discriminatedUnion('method', [
  z.object({ ...common, method: z.literal('upi'), upiId: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{2,100}@[a-z][a-z0-9]{1,60}$/, 'Enter a valid UPI ID, such as name@bank') }),
  z.object({ ...common, method: z.literal('bank'),
    accountNumber: z.string().trim().regex(/^\d{9,18}$/, 'Enter a valid account number'), ifsc: upper(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Enter a valid IFSC code') }),
]);

const tail = (value: string) => `••••${value.slice(-4)}`;

/** Where the carrier's earnings go. Numbers are masked even for their owner. */
export const GET = userRoute(async ({ db, user }) => {
  const a = must(await db.from('payout_accounts').select('*').eq('user_id', user.id).limit(1))[0];
  return { account: a ? { method: a.method, name: a.account_name, target: a.upi_id ?? `${a.ifsc} ${tail(a.account_number)}`, pan: tail(a.pan) } : null };
});

export const PUT = userRoute(async ({ request, db, user }) => {
  const b = Body.parse(await request.json());
  await limit(db, user.id, 'payout_account', 10, '1 day');
  const { error } = await db.rpc('save_payout_account', {
    p_user: user.id, p_method: b.method, p_name: b.accountName, p_pan: b.pan,
    p_upi: b.method === 'upi' ? b.upiId : null, p_account: b.method === 'bank' ? b.accountNumber : null, p_ifsc: b.method === 'bank' ? b.ifsc : null,
  });
  if (error) throw error;
  return { ok: true };
});
