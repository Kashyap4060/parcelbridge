import { useCallback, useEffect, useRef, useState } from 'react';
import { messageOf } from '@/lib/api';

/** Loads data once and on demand. `load` must be stable (wrap it in useCallback or define it at module level). */
export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const latest = useRef(0);
  const reload = useCallback(async () => {
    const id = ++latest.current;
    try {
      const next = await load();
      if (id === latest.current) {
        setData(next);
        setError('');
      }
    } catch (e) {
      if (id === latest.current) setError(messageOf(e));
    }
  }, [load]);
  useEffect(() => {
    reload();
    const counter = latest;
    return () => { counter.current++; };
  }, [reload]);
  return { data, error, loading: data === undefined && !error, reload };
}
