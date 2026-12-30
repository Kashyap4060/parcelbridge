import { z } from 'zod';
import { limit, requireRole, userRoute } from '@/lib/server/http';
import { lookupPnr } from '@/lib/server/pnr';

export const dynamic = 'force-dynamic';

export const GET = userRoute(async ({ db, user, params }) => {
  requireRole(user, 'carrier');
  const pnr = z.string().regex(/^\d{10}$/, 'A PNR has 10 digits').parse(params.pnr);
  await limit(db, user.id, 'pnr', 20, '1 day');
  return lookupPnr(db, pnr);
});
