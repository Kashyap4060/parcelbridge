import { z } from 'zod';
import { must, requireAdmin, userRoute } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

export const GET = userRoute(async ({ db, user }) => {
  requireAdmin(user);
  return {
    messages: must(await db.from('contact_messages').select('id, name, email, subject, message, created_at, handled_at')
      .order('created_at', { ascending: false }).limit(200)),
  };
});

export const PATCH = userRoute(async ({ request, db, user }) => {
  requireAdmin(user);
  const { id, handled } = z.object({ id: z.uuid(), handled: z.boolean() }).parse(await request.json());
  const { error } = await db.from('contact_messages').update({ handled_at: handled ? new Date().toISOString() : null }).eq('id', id);
  if (error) throw error;
  return { ok: true };
});
