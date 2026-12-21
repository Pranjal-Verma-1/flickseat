import { useCallback, useEffect, useRef, useState } from 'react';
import { isAbortError } from '../lib/discoveryClient';
import { DiscoveryApiError } from '../types/discovery';

export interface AsyncResourceState<T> {
  data: T | null;
  isLoading: boolean;
  isRefreshing: boolean;
  error: DiscoveryApiError | null;
  retry: () => void;
  setData: (next: T | null) => void;
}

/**
 * Reusable abort-safe async loader with monotonic request tracking.
 * Stale responses from superseded filter states are discarded automatically.
 */
export function useDiscoveryQuery<T>(
  fetcher: (signal: AbortSignal) => Promise<T>,
  deps: readonly unknown[],
  options: { enabled?: boolean; resetKey?: string } = {},
): AsyncResourceState<T> {
  const enabled = options.enabled ?? true;
  const resetKey = options.resetKey;
  const [data, setData] = useState<T | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(enabled);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<DiscoveryApiError | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const seqRef = useRef(0);
  const dataRef = useRef<T | null>(null);
  const prevResetKeyRef = useRef<string | undefined>(resetKey);

  const retry = useCallback(() => {
    setRetryToken((n) => n + 1);
  }, []);

  const updateData = useCallback((next: T | null) => {
    seqRef.current += 1;
    dataRef.current = next;
    setData(next);
    setError(null);
    setIsLoading(false);
    setIsRefreshing(false);
  }, []);

  useEffect(() => {
    if (prevResetKeyRef.current !== resetKey) {
      prevResetKeyRef.current = resetKey;
      dataRef.current = null;
      setData(null);
    }

    if (!enabled) {
      seqRef.current += 1;
      setIsLoading(false);
      setIsRefreshing(false);
      return;
    }

    const requestSeq = ++seqRef.current;
    const controller = new AbortController();

    if (dataRef.current === null) {
      setIsLoading(true);
    } else {
      setIsRefreshing(true);
    }
    setError(null);

    void fetcher(controller.signal)
      .then((result) => {
        if (controller.signal.aborted || seqRef.current !== requestSeq) {
          return;
        }
        dataRef.current = result;
        setData(result);
        setError(null);
        setIsLoading(false);
        setIsRefreshing(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err) || seqRef.current !== requestSeq) {
          return;
        }
        const normalizedError =
          err instanceof DiscoveryApiError
            ? err
            : new DiscoveryApiError(
                'UNKNOWN_ERROR',
                err instanceof Error ? err.message : 'Unable to load FlickSeat data.',
                0,
              );
        setError(normalizedError);
        setIsLoading(false);
        setIsRefreshing(false);
      });

    return () => {
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, retryToken, ...deps]);

  return { data, isLoading, isRefreshing, error, retry, setData: updateData };
}

/**
 * Debounces text input values cleanly without interfering with external URL synchronization
 * (browser Back/Forward navigation or filter reset buttons).
 */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(value);
    }, delayMs);
    return () => {
      window.clearTimeout(timer);
    };
  }, [value, delayMs]);

  return debounced;
}
