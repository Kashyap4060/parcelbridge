import { useCallback, useEffect, useRef, useState } from 'react';
import { popularStations as loadPopular, searchStations as search, type Station } from '@/lib/stationService';

export function useStationSearch() {
  const [stations, setStations] = useState<Station[]>([]);
  const [popularStations, setPopular] = useState<Station[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef(0);

  useEffect(() => {
    loadPopular().then(setPopular, () => undefined);
    return () => clearTimeout(timer.current);
  }, []);

  const clearResults = useCallback(() => {
    clearTimeout(timer.current);
    latest.current++;
    setStations([]);
    setIsLoading(false);
    setError('');
  }, []);

  const searchStations = useCallback((term: string) => {
    clearTimeout(timer.current);
    const id = ++latest.current; // a slow earlier answer must not replace a newer one
    setIsLoading(true);
    setError('');
    timer.current = setTimeout(async () => {
      try {
        const found = await search(term);
        if (id === latest.current) setStations(found);
      } catch (e) {
        if (id === latest.current) setError(e instanceof Error ? e.message : 'Search failed');
      } finally {
        if (id === latest.current) setIsLoading(false);
      }
    }, 250);
  }, []);

  return { stations, popularStations, isLoading, error, searchStations, clearResults };
}
