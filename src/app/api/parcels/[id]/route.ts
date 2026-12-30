import { z } from 'zod';
import { ApiError, must, userRoute } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

/** What the two parties need to meet: each other's name and phone, and the code for the sender only. */
export const GET = userRoute(async ({ db, user, params }) => {
  const id = z.uuid('Parcel not found').parse(params.id);
  const parcel = must(await db.from('parcel_requests')
    .select('id, sender_id, carrier_id, status, matched_journey_id').eq('id', id).limit(1))[0];
  if (!parcel || (parcel.sender_id !== user.id && parcel.carrier_id !== user.id)) throw new ApiError(404, 'Parcel not found.');
  const isSender = parcel.sender_id === user.id;
  const otherId = isSender ? parcel.carrier_id : parcel.sender_id;
  const active = ['ACCEPTED', 'IN_TRANSIT'].includes(parcel.status);

  const [other, journey, secret] = await Promise.all([
    otherId ? db.from('user_profiles').select('first_name, last_name, phone_number, is_aadhaar_verified').eq('id', otherId).maybeSingle() : null,
    parcel.matched_journey_id ? db.from('train_journeys')
      .select('id, train_number, train_name, source_station, destination_station, journey_date, departure_time, arrival_date, arrival_time, coach_number, seat_number, pnr_verified')
      .eq('id', parcel.matched_journey_id).maybeSingle() : null,
    isSender && active ? db.from('parcel_secrets').select('delivery_otp').eq('parcel_id', id).maybeSingle() : null,
  ]);
  for (const r of [other, journey, secret]) if (r?.error) throw r.error;
  return {
    contact: other?.data ? {
      name: `${other.data.first_name} ${other.data.last_name}`.trim(),
      phone: active ? other.data.phone_number : null,
      verified: other.data.is_aadhaar_verified,
    } : null,
    journey: journey?.data ?? null,
    deliveryCode: secret?.data?.delivery_otp ?? null,
  };
});
