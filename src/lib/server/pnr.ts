/** PNR lookup. The RapidAPI key stays on the server. */
import type { SupabaseClient } from '@supabase/supabase-js';
import { ApiError, must } from './http';
import { COACHES } from '@/lib/coaches';

export interface PnrDetails {
  trainNumber: string;
  trainName: string;
  from: { code: string; name: string } | null;
  to: { code: string; name: string } | null;
  departureDate: string;
  departureTime: string;
  arrivalDate: string;
  arrivalTime: string;
  coachType: string;
  coachNumber: string;
  seatNumber: string;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** "Nov 7, 2025 8:05:00 AM" is Indian time; keep the digits and never convert zones. */
export function splitDateTime(raw: unknown): { date: string; time: string } {
  const m = String(raw ?? '').trim().match(/^([A-Za-z]{3})[a-z]*\s+(\d{1,2}),?\s+(\d{4})\s+(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)$/i);
  const month = m ? MONTHS.indexOf(m[1].toLowerCase()) : -1;
  if (!m || month < 0) return { date: '', time: '' };
  const hour = (Number(m[4]) % 12) + (m[6].toUpperCase() === 'PM' ? 12 : 0);
  const pad = (n: number | string) => String(n).padStart(2, '0');
  return { date: `${m[3]}-${pad(month + 1)}-${pad(m[2])}`, time: `${pad(hour)}:${m[5]}` };
}

const CLASSES = new Set<string>(COACHES.map(([code]) => code));

/** Station codes renamed since the timetable was published. */
const RENAMED: Record<string, string> = { CSTM: 'CSMT', MMCT: 'BCT', PRYJ: 'ALD', DDU: 'MGS', RKMP: 'HBJ', AYC: 'FD' };

async function station(db: SupabaseClient, raw: unknown) {
  const value = String(raw ?? '').trim().toUpperCase();
  if (!value) return null;
  const code = RENAMED[value] ?? value;
  return must(await db.from('railway_stations').select('code, name').eq('code', code).limit(1))[0] ?? null;
}

export async function lookupPnr(db: SupabaseClient, pnr: string): Promise<PnrDetails> {
  const key = process.env.RAPIDAPI_KEY;
  if (!key) throw new ApiError(503, 'Automatic PNR lookup is not available. Please fill in the details below.');
  const host = 'irctc-indian-railway-pnr-status.p.rapidapi.com';
  let response: Response;
  try {
    response = await fetch(`https://${host}/getPNRStatus/${pnr}`, {
      headers: { 'X-RapidAPI-Host': host, 'X-RapidAPI-Key': key }, cache: 'no-store', signal: AbortSignal.timeout(12000),
    });
  } catch {
    throw new ApiError(504, 'PNR lookup timed out. Please fill in the details below.');
  }
  if (!response.ok) {
    console.error('PNR lookup failed with status', response.status);
    throw new ApiError(502, 'PNR lookup is unavailable right now. Please fill in the details below.');
  }
  const body = await response.json();
  const d = body?.data;
  if (!d?.trainNumber) throw new ApiError(404, 'No booking was found for this PNR.');
  const passenger = d.passengerList?.[0] ?? {};
  const departure = splitDateTime(d.dateOfJourney);
  const arrival = splitDateTime(d.arrivalDate);
  return {
    trainNumber: String(d.trainNumber),
    trainName: String(d.trainName ?? ''),
    from: await station(db, d.boardingPoint || d.sourceStation),
    to: await station(db, d.reservationUpto || d.destinationStation),
    departureDate: departure.date, departureTime: departure.time,
    arrivalDate: arrival.date, arrivalTime: arrival.time,
    coachType: CLASSES.has(String(d.journeyClass).toUpperCase()) ? String(d.journeyClass).toUpperCase() : '',
    coachNumber: String(passenger.currentCoachId || passenger.bookingCoachId || ''),
    seatNumber: String(passenger.currentBerthNo || passenger.bookingBerthNo || ''),
  };
}
