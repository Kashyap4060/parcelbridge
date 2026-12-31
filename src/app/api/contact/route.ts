import { createHmac } from 'node:crypto';
import { z } from 'zod';
import { MAX_MESSAGE, SUBJECTS } from '@/lib/contact';
import { getAdmin } from '@/lib/server/admin';
import { operate, publicRoute } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

const Message = z.object({
  name: z.string('Enter your name.').trim().min(1, 'Enter your name.').max(100, 'That name is too long.'),
  email: z.string('Enter your email address.').trim().toLowerCase().max(200, 'That email address is too long.').pipe(z.email('Enter a valid email address.')),
  subject: z.enum(SUBJECTS, 'Choose a subject.'),
  message: z.string('Write a message.').trim().min(1, 'Write a message.').max(MAX_MESSAGE, `Keep your message under ${MAX_MESSAGE} characters.`),
  website: z.string().optional(),
});

/** Open to everyone, so it is limited per network address. */
export const POST = publicRoute(async request => {
  const form = Message.parse(await request.json());
  // People cannot see this field. Bots fill it in, and are told all went well.
  if (form.website) return { ok: true };
  const address = request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown';
  await operate(getAdmin(), 'save_contact_message', {
    p_name: form.name, p_email: form.email, p_subject: form.subject, p_message: form.message,
    p_sender: createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!).update(address).digest('hex'),
  });
  return { ok: true };
});
