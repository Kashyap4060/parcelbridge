import { z } from 'zod';
import { ApiError, limit, userRoute } from '@/lib/server/http';
import { quickekyc } from '@/lib/server/quickekyc';

export const dynamic = 'force-dynamic';

export const POST = userRoute(async ({ request, db, user }) => {
  const { aadhaarNumber } = z.object({ aadhaarNumber: z.string().regex(/^\d{12}$/, 'An Aadhaar number has 12 digits') }).parse(await request.json());
  await limit(db, user.id, 'aadhaar', 5, '1 day');
  const result = await quickekyc<{ otp_sent: boolean }>('generate-otp', { id_number: aadhaarNumber });
  if (result.status !== 'success' || !result.data?.otp_sent) throw new ApiError(400, 'We could not send an OTP for this Aadhaar number.');
  // Only the last four digits are ever stored.
  const { error } = await db.from('aadhaar_otp_requests').insert({
    request_id: String(result.request_id), user_id: user.id, aadhaar_last4: aadhaarNumber.slice(-4),
  });
  if (error) throw error;
  return { requestId: result.request_id };
});
