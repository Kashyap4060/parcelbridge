import { must, requireRole, userRoute } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

/** Paid parcels that fit one of the carrier's upcoming journeys. Receiver details are not included. */
export const GET = userRoute(async ({ db, user }) => {
  requireRole(user, 'carrier');
  const parcels = must(await db.rpc('available_parcels', { p_carrier: user.id })) as { days_apart: number; same_coach: boolean }[];
  parcels.sort((a, b) => a.days_apart - b.days_apart || Number(b.same_coach) - Number(a.same_coach));
  return { parcels };
});
