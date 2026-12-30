import { supabase } from './supabase';

export type ParcelStatus = 'PENDING_PAYMENT' | 'SEARCHING_CARRIER' | 'ACCEPTED' | 'IN_TRANSIT' | 'DELIVERED' | 'CANCELLED';

export interface Parcel {
  id: string; status: ParcelStatus; payment_status: string;
  pickup_station: string; drop_station: string; weight: number; length: number; width: number; height: number;
  parcel_type: string; description: string | null; receiver_name: string; receiver_phone: string;
  preferred_date: string; estimated_fare: number; matched_journey_id: string | null; created_at: string; delivered_at: string | null;
}

export interface Journey {
  id: string; pnr: string; pnr_verified: boolean; train_number: string; train_name: string | null;
  source_station: string; destination_station: string; journey_date: string; departure_time: string | null;
  arrival_date: string | null; arrival_time: string | null; coach_type: string | null; coach_number: string | null; seat_number: string | null;
}

export interface ParcelParties {
  contact: { name: string; phone: string | null; verified: boolean } | null;
  journey: Omit<Journey, 'pnr'> | null;
  deliveryCode: string | null;
}

export const STATUS: Record<ParcelStatus, { label: string; color: string }> = {
  PENDING_PAYMENT: { label: 'Payment due', color: 'bg-amber-100 text-amber-800' },
  SEARCHING_CARRIER: { label: 'Finding a carrier', color: 'bg-blue-100 text-blue-800' },
  ACCEPTED: { label: 'Carrier found', color: 'bg-indigo-100 text-indigo-800' },
  IN_TRANSIT: { label: 'On the way', color: 'bg-purple-100 text-purple-800' },
  DELIVERED: { label: 'Delivered', color: 'bg-green-100 text-green-800' },
  CANCELLED: { label: 'Cancelled', color: 'bg-gray-200 text-gray-700' },
};

function rows<T>(result: { data: unknown; error: { message: string } | null }): T[] {
  if (result.error) {
    console.error(result.error.message);
    throw new Error('Could not load your data. Please try again.');
  }
  return result.data as T[];
}

const signedInId = async () => {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error('Please sign in again.');
  return data.session.user.id;
};

// Someone may have both sent and carried parcels, so each list filters by the part they played.
export const sentParcels = async () =>
  rows<Parcel>(await supabase.from('parcel_requests').select('*').eq('sender_id', await signedInId()).order('created_at', { ascending: false }));
export const carriedParcels = async () =>
  rows<Parcel>(await supabase.from('parcel_requests').select('*').eq('carrier_id', await signedInId()).order('accepted_at', { ascending: false }));
export const myJourneys = async () =>
  rows<Journey>(await supabase.from('train_journeys').select('*').order('journey_date', { ascending: false }));

export interface WalletEntry { id: string; type: 'CREDIT' | 'DEBIT' | 'LOCK' | 'UNLOCK' | 'FORFEIT'; amount: number; description: string; created_at: string }
export const walletEntries = async () =>
  rows<WalletEntry>(await supabase.from('wallet_transactions').select('*').order('created_at', { ascending: false }).limit(200));

export async function deleteJourney(id: string) {
  const deleted = rows(await supabase.from('train_journeys').delete().eq('id', id).select('id'));
  if (!deleted.length) throw new Error('This journey is carrying a parcel, so it cannot be deleted.');
}
