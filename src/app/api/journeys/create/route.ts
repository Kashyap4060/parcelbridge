import { z } from 'zod';
import { ApiError, limit, must, requireRole, userRoute } from '@/lib/server/http';
import { lookupPnr } from '@/lib/server/pnr';
import { addDays, todayInIndia } from '@/lib/validation';

export const dynamic = 'force-dynamic';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date');
const time = z.string().regex(/^\d{2}:\d{2}$/, 'Enter a valid time');
const optional = <T extends z.ZodType>(schema: T) => z.preprocess(v => (v === '' ? undefined : v), schema.optional());

const Body = z.object({
  pnr: z.string().regex(/^\d{10}$/, 'A PNR has 10 digits'),
  trainNumber: z.string().trim().regex(/^\d{4,5}$/, 'Enter a valid train number'),
  trainName: z.string().trim().max(100).optional(),
  fromCode: z.string().trim().toUpperCase().min(1, 'Choose where you board').max(10),
  toCode: z.string().trim().toUpperCase().min(1, 'Choose where you get off').max(10),
  departureDate: date,
  departureTime: optional(time),
  arrivalDate: optional(date),
  arrivalTime: optional(time),
  coachType: z.string().max(20).optional(),
  coachNumber: z.string().trim().max(10).optional(),
  seatNumber: z.string().trim().max(10).optional(),
});

export const POST = userRoute(async ({ request, db, user }) => {
  requireRole(user, 'carrier');
  const b = Body.parse(await request.json());
  if (b.fromCode === b.toCode) throw new ApiError(400, 'Boarding and destination stations must be different.');
  const today = todayInIndia();
  if (b.departureDate < today || b.departureDate > addDays(today, 120)) {
    throw new ApiError(400, 'Choose a journey within the next 120 days.');
  }
  if (b.arrivalDate && b.arrivalDate < b.departureDate) throw new ApiError(400, 'Arrival cannot be before departure.');
  await limit(db, user.id, 'journey', 20, '1 day');

  const stations = must(await db.from('railway_stations').select('code, name').in('code', [b.fromCode, b.toCode]));
  const name = (code: string) => stations.find(s => s.code === code)?.name as string | undefined;
  if (!name(b.fromCode) || !name(b.toCode)) throw new ApiError(400, 'Choose both stations from the list.');

  // "Verified" is decided here by matching the booking, never by what the browser claims.
  const booking = await lookupPnr(db, b.pnr).catch(() => null);
  const verified = !!booking && booking.trainNumber === b.trainNumber && booking.from?.code === b.fromCode
    && booking.to?.code === b.toCode && booking.departureDate === b.departureDate;

  const { data, error } = await db.from('train_journeys').insert({
    carrier_id: user.id, pnr: b.pnr, pnr_verified: verified,
    train_number: b.trainNumber, train_name: b.trainName || null,
    source_station: name(b.fromCode), source_station_code: b.fromCode,
    destination_station: name(b.toCode), destination_station_code: b.toCode,
    journey_date: b.departureDate, departure_time: b.departureTime ?? null,
    arrival_date: b.arrivalDate ?? null, arrival_time: b.arrivalTime ?? null,
    coach_type: b.coachType || null, coach_number: b.coachNumber || null, seat_number: b.seatNumber || null,
  }).select('id').single();
  if (error?.code === '23505') throw new ApiError(409, 'This PNR has already been added.');
  if (error) throw error;
  return { id: data.id, verified };
});
