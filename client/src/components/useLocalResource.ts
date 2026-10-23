import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';

// Ignore reads from an earlier focus/retry so they cannot overwrite fresher data.
export function useLocalResource<T>(read: () => Promise<T>, initial: T) {
  const [data, setData] = useState<T>(initial);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const generation = useRef(0);
  const reload = useCallback(async () => {
    const current = ++generation.current;
    setLoading(true);
    setError(false);
    try {
      const value = await read();
      if (current === generation.current) setData(value);
    } catch {
      if (current === generation.current) setError(true);
    } finally {
      if (current === generation.current) setLoading(false);
    }
  }, [read]);
  useFocusEffect(useCallback(() => {
    void reload();
    return () => { generation.current++; };
  }, [reload]));
  return { data, setData, loading, error, reload };
}
