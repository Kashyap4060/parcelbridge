import { z } from 'zod';
import { ApiError, must, operate, requireRole, userRoute } from '@/lib/server/http';
import { CARRIER_SHARE, COLLATERAL } from '@/lib/rules';

export const dynamic = 'force-dynamic';

export const POST = userRoute(async ({ request, db, user, params }) => {
  const parcel = z.uuid('Parcel not found').parse(params.id);
  switch (params.action) {
    case 'pay-from-wallet':
      return operate(db, 'pay_parcel_from_wallet', { p_user: user.id, p_parcel: parcel });
    case 'cancel':
      return operate(db, 'cancel_parcel', { p_sender: user.id, p_parcel: parcel });
    case 'accept': {
      requireRole(user, 'carrier');
      const { journeyId } = z.object({ journeyId: z.uuid('Choose a journey') }).parse(await request.json());
      const profile = must(await db.from('user_profiles').select('is_aadhaar_verified').eq('id', user.id).single());
      if (!profile.is_aadhaar_verified) throw new ApiError(403, 'Verify your Aadhaar before accepting parcels.');
      return operate(db, 'accept_parcel', { p_carrier: user.id, p_parcel: parcel, p_journey: journeyId, p_collateral: COLLATERAL });
    }
    // The operations below check that the caller is this parcel's carrier.
    case 'pickup':
      return operate(db, 'pickup_parcel', { p_carrier: user.id, p_parcel: parcel });
    case 'deliver': {
      const { code } = z.object({ code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit delivery code') }).parse(await request.json());
      return operate(db, 'deliver_parcel', { p_carrier: user.id, p_parcel: parcel, p_otp: code, p_carrier_share: CARRIER_SHARE });
    }
    case 'release':
      return operate(db, 'cancel_delivery', { p_carrier: user.id, p_parcel: parcel });
    default:
      throw new ApiError(404, 'Unknown action.');
  }
});
