import { z } from 'zod';
import { ApiError, must, userRoute, type Caller } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

function requireAdmin(user: Caller) {
  if (!user.isAdmin) throw new ApiError(403, 'Admins only.');
}

export const GET = userRoute(async ({ db, user }) => {
  requireAdmin(user);
  return {
    users: must(await db.from('user_profiles')
      .select('id, email, first_name, last_name, role, is_aadhaar_verified, aadhaar_last4, aadhaar_name, aadhaar_verified_at, created_at')
      .order('created_at', { ascending: false }).limit(200)),
  };
});

/** Manual override, for people whose documents were checked offline. */
export const PATCH = userRoute(async ({ request, db, user }) => {
  requireAdmin(user);
  const { userId, verified } = z.object({ userId: z.uuid(), verified: z.boolean() }).parse(await request.json());
  const { error } = await db.from('user_profiles')
    .update({ is_aadhaar_verified: verified, aadhaar_verified_at: verified ? new Date().toISOString() : null }).eq('id', userId);
  if (error) throw error;
  console.log(`Aadhaar status of ${userId} set to ${verified} by admin ${user.id}`);
  return { ok: true };
});
