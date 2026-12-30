import { supabase } from './supabase';

export interface Station {
  code: string;
  name: string;
}

const POPULAR = ['NDLS', 'BCT', 'CSMT', 'HWH', 'MAS', 'SBC', 'SC', 'PUNE', 'ADI', 'JP', 'LKO', 'PNBE'];

export async function searchStations(term: string): Promise<Station[]> {
  const { data, error } = await supabase.rpc('search_stations', { q: term });
  if (error) throw new Error('Could not search stations. Please try again.');
  return data ?? [];
}

export async function popularStations(): Promise<Station[]> {
  const { data } = await supabase.from('railway_stations').select('code, name').in('code', POPULAR);
  return (data ?? []).sort((a, b) => POPULAR.indexOf(a.code) - POPULAR.indexOf(b.code));
}

/** Distance in km on the shortest direct train, or null if there is none. */
export async function getStationDistance(from: string, to: string): Promise<number | null> {
  const { data, error } = await supabase.rpc('station_distance', { a: from, b: to });
  if (error) throw new Error('Could not work out the distance. Please try again.');
  return data === null ? null : Number(data);
}
