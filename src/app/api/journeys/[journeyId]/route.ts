import { z } from 'zod';
import { ApiError, must, userRoute } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

/** Visible to its carrier, and to senders whose parcel travels on it (without the PNR). */
export const GET = userRoute(async ({ db, user, params }) => {
  const id = z.uuid('Journey not found').parse(params.journeyId);
  const journey = must(await db.from('train_journeys').select('*').eq('id', id).limit(1))[0];
  const own = journey?.carrier_id === user.id;
  if (journey && !own) {
    const linked = must(await db.from('parcel_requests').select('id').eq('matched_journey_id', id).eq('sender_id', user.id).limit(1));
    if (!linked.length) throw new ApiError(404, 'Journey not found.');
  }
  if (!journey) throw new ApiError(404, 'Journey not found.');
  const [carrier, stops] = await Promise.all([
    db.from('user_profiles').select('first_name, last_name').eq('id', journey.carrier_id).single(),
    db.from('train_stops').select('sequence, station_code, distance_km, arrival_time, departure_time')
      .eq('train_no', journey.train_number.replace(/^0+/, '')).order('sequence'),
  ]);
  const c = must(carrier);
  const all = must(stops);
  const from = all.findIndex(s => s.station_code === journey.source_station_code);
  const to = all.findIndex(s => s.station_code === journey.destination_station_code);
  return {
    journey: { ...journey, carrier_id: undefined, pnr: own ? journey.pnr : null, carrierName: `${c.first_name} ${c.last_name}`.trim() },
    route: from >= 0 && to > from ? all.slice(from, to + 1) : [],
  };
});
