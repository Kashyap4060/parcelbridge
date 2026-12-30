import { z } from 'zod';
import { ApiError, operate, userRoute } from '@/lib/server/http';
import { sendRefunds } from '@/lib/server/refunds';
import { CARRIER_SHARE } from '@/lib/rules';

export const dynamic = 'force-dynamic';

/** Accepting is not here: a carrier accepts by paying the deposit (see payments/orders). */
export const POST = userRoute(async ({ request, db, user, params }) => {
  const parcel = z.uuid('Parcel not found').parse(params.id);
  switch (params.action) {
    case 'cancel': {
      const result = await operate(db, 'cancel_parcel', { p_sender: user.id, p_parcel: parcel });
      if (result.refunded) await sendRefunds(db);
      return result;
    }
    // The operations below check that the caller is this parcel's carrier.
    case 'pickup':
      return operate(db, 'pickup_parcel', { p_carrier: user.id, p_parcel: parcel });
    case 'deliver': {
      const { code } = z.object({ code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit delivery code') }).parse(await request.json());
      const result = await operate(db, 'deliver_parcel', { p_carrier: user.id, p_parcel: parcel, p_otp: code, p_carrier_share: CARRIER_SHARE });
      await sendRefunds(db);
      return result;
    }
    case 'release': {
      const result = await operate(db, 'cancel_delivery', { p_carrier: user.id, p_parcel: parcel });
      if (!result.deposit_kept) await sendRefunds(db);
      return result;
    }
    default:
      throw new ApiError(404, 'Unknown action.');
  }
});
