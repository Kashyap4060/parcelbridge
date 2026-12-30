import { z } from 'zod';
import { ApiError, limit, must, requireRole, userRoute } from '@/lib/server/http';
import { priceParcel, sizeProblem } from '@/lib/pricing';
import { todayInIndia, addDays, phoneSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';

const Body = z.object({
  pickupStationCode: z.string().trim().toUpperCase().min(1, 'Choose a pickup station').max(10),
  dropStationCode: z.string().trim().toUpperCase().min(1, 'Choose a drop station').max(10),
  weight: z.number(), length: z.number(), width: z.number(), height: z.number(),
  parcelType: z.string().trim().min(1, 'Choose a parcel type').max(60),
  description: z.string().trim().max(500).optional(),
  receiverName: z.string().trim().min(2, 'Enter the receiver name').max(100),
  receiverPhone: phoneSchema,
  preferredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a delivery date'),
  coachType: z.string().max(20).optional(),
});

/** Creates an unpaid parcel. The fee is always computed here, never taken from the browser. */
export const POST = userRoute(async ({ request, db, user }) => {
  requireRole(user, 'sender');
  const b = Body.parse(await request.json());
  if (b.pickupStationCode === b.dropStationCode) throw new ApiError(400, 'Pickup and drop stations must be different.');
  const problem = sizeProblem(b);
  if (problem) throw new ApiError(400, problem);
  const today = todayInIndia();
  if (b.preferredDate < today || b.preferredDate > addDays(today, 120)) {
    throw new ApiError(400, 'Choose a date within the next 120 days.');
  }
  await limit(db, user.id, 'parcel', 30, '1 day');

  const stations = must(await db.from('railway_stations').select('code, name').in('code', [b.pickupStationCode, b.dropStationCode]));
  const name = (code: string) => stations.find(s => s.code === code)?.name as string | undefined;
  const pickup = name(b.pickupStationCode);
  const drop = name(b.dropStationCode);
  if (!pickup || !drop) throw new ApiError(400, 'Choose both stations from the list.');

  const distance = await db.rpc('station_distance', { a: b.pickupStationCode, b: b.dropStationCode });
  if (distance.error) throw distance.error;
  const fee = priceParcel(b, distance.data === null ? null : Number(distance.data));

  const parcel = must(await db.from('parcel_requests').insert({
    sender_id: user.id,
    pickup_station: pickup, pickup_station_code: b.pickupStationCode,
    drop_station: drop, drop_station_code: b.dropStationCode,
    weight: b.weight, length: b.length, width: b.width, height: b.height,
    parcel_type: b.parcelType, description: b.description || null,
    receiver_name: b.receiverName, receiver_phone: b.receiverPhone,
    preferred_date: b.preferredDate, coach_type: b.coachType || null,
    estimated_fare: fee.totalFee, fee_breakdown: fee,
  }).select('id, estimated_fare').single());
  return { id: parcel.id, amount: Number(parcel.estimated_fare), fee };
});
