import { z } from 'zod';
import { ApiError, limit, must, userRoute } from '@/lib/server/http';
import { quickekyc } from '@/lib/server/quickekyc';

export const dynamic = 'force-dynamic';

export const POST = userRoute(async ({ request, db, user }) => {
  const { requestId, otp } = z.object({
    requestId: z.union([z.number(), z.string()]),
    otp: z.string().regex(/^\d{6}$/, 'The OTP has 6 digits'),
  }).parse(await request.json());
  await limit(db, user.id, 'aadhaar-otp', 15, '1 day');
  // The request must have been started by this user, or anyone's OTP could verify them.
  const pending = must(await db.from('aadhaar_otp_requests').select('aadhaar_last4').eq('request_id', String(requestId)).eq('user_id', user.id).limit(1))[0];
  if (!pending) throw new ApiError(404, 'Please request a new OTP.');
  const result = await quickekyc<{ aadhaar_data?: { full_name?: string } }>('submit-otp', { request_id: requestId, otp });
  const name = result.data?.aadhaar_data?.full_name;
  if (result.status !== 'success' || !name) throw new ApiError(400, 'That OTP is not correct or has expired.');
  const { error } = await db.from('user_profiles').update({
    is_aadhaar_verified: true, aadhaar_last4: pending.aadhaar_last4, aadhaar_name: name, aadhaar_verified_at: new Date().toISOString(),
  }).eq('id', user.id);
  if (error) throw error;
  await db.from('aadhaar_otp_requests').delete().eq('request_id', String(requestId));
  return { verified: true, name, last4: pending.aadhaar_last4 };
});
