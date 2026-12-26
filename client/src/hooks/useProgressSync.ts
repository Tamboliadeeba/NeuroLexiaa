/**
 * useProgressSync.ts
 *
 * Polls GET /api/children/:id/sessions?period=week|month every 10 s.
 * - Pauses when document is hidden (Page Visibility API).
 * - Refetches immediately on window focus.
 * - Refetches immediately when childId or period changes.
 * - Uses ETag / If-None-Match so unchanged data returns 304 (no re-render).
 * - keepPreviousData=true: data never flashes to null between fetches.
 * - Tracks lastRefreshed so the UI can show "Updated just now".
 *
 * Stale-closure fix: the poll timer always calls through a stable ref
 * (fetchRef) so it picks up the latest childId/period/etag without
 * needing to cancel and restart the timer on every parameter change.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { api } from '../services/api';

export type ProgressPeriod = 'week' | 'month';

export interface GameProgressData {
  verified_sessions: number;
  avg_accuracy: number | null;
  total_points: number;
  hints_used: number;
  replay_count: number;
  self_reported_count: number;
  error_totals: Record<string, number>;
  daily_accuracy: { day: string; accuracy: number }[];
  story_session_count?: number;
  story_accuracy?: number | null;
  hardest_story_type?: string | null;
}

export interface SelfReportedSession {
  id: string;
  game_type: string;
  ended_at: string;
  self_reported_count: number;
}

export interface BubblesData {
  session_count: number;
  avg_crystals_lit: number | null;
  accuracy: number | null;
  confused_pairs: { cat: string; count: number }[];
}

export interface AstroData {
  sentences_perfect: number;
  missed_words: { word: string; count: number }[];
}

export interface ProgressData {
  period: ProgressPeriod;
  lastUpdated: string | null;
  summary: {
    total_sessions: number;
    avg_accuracy: number | null;
    total_points: number;
  };
  current_levels: Record<string, number>;
  by_game: Record<string, GameProgressData>;
  self_reported_sessions: SelfReportedSession[];
  accuracy_trend: { day: string; accuracy: number }[];
  bubbles_data?: BubblesData;
  astro_data?: AstroData;
}

interface UseProgressSyncResult {
  data: ProgressData | null;
  loading: boolean;
  error: string | null;
  lastRefreshed: Date | null;
  refetch: () => void;
}

const POLL_INTERVAL_MS = 10_000;

export function useProgressSync(
  childId: string | null,
  period: ProgressPeriod,
): UseProgressSyncResult {
  const [data, setData]           = useState<ProgressData | null>(null);
  const [loading, setLoading]     = useState(false);
  const [error, setError]         = useState<string | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);

  // Stable refs so the timer always sees the latest values
  const childIdRef  = useRef(childId);
  const periodRef   = useRef(period);
  const etagRef     = useRef<string | null>(null);
  const mountedRef  = useRef(true);
  const timerRef    = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep refs in sync with props
  useEffect(() => { childIdRef.current = childId; }, [childId]);
  useEffect(() => { periodRef.current = period; }, [period]);

  // The actual fetch — always reads from refs so it's always fresh
  const doFetch = useCallback(async () => {
    const cid = childIdRef.current;
    const per = periodRef.current;
    if (!cid) return;
    if (document.hidden) return;

    setLoading(true);
    try {
      const headers: Record<string, string> = {};
      if (etagRef.current) headers['If-None-Match'] = etagRef.current;

      const res = await api.get<ProgressData>(
        `/api/children/${cid}/sessions?period=${per}`,
        { headers, validateStatus: (s) => s < 500 },
      );

      if (!mountedRef.current) return;

      if (res.status === 304) {
        setLastRefreshed(new Date());
        setError(null);
      } else if (res.status === 200) {
        const newEtag = res.headers['etag'] as string | undefined;
        if (newEtag) etagRef.current = newEtag;
        setData(res.data);
        setLastRefreshed(new Date());
        setError(null);
      } else if (res.status === 404) {
        setError('Child not found');
      }
    } catch {
      if (mountedRef.current) setError('progress_error');
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, []); // stable — reads everything from refs

  // Stable polling loop
  const scheduleNext = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      doFetch().finally(scheduleNext);
    }, POLL_INTERVAL_MS);
  }, [doFetch]);

  // Exposed refetch: immediate fetch + reschedule
  const refetch = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    doFetch().finally(scheduleNext);
  }, [doFetch, scheduleNext]);

  // Reset ETag + clear stale data when childId or period changes, then fetch
  useEffect(() => {
    etagRef.current = null;
    setData(null);
    setError(null);
    refetch();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [childId, period]);

  // Refetch on tab visibility restored
  useEffect(() => {
    function onVisible() { if (!document.hidden) refetch(); }
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refetch]);

  // Refetch on window focus
  useEffect(() => {
    window.addEventListener('focus', refetch);
    return () => window.removeEventListener('focus', refetch);
  }, [refetch]);

  // Cleanup on unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return { data, loading, error, lastRefreshed, refetch };
}
