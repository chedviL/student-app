import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabaseClient';
import type { Student } from '../types/student';
import { loadErrorMessage } from '../utils/dbErrors';

const QUIET_REFRESH_MS = 60_000;

interface Options<T> {
  table: 'students' | 'alumni';
  load: () => Promise<T[]>;
  mapRow: (row: Record<string, unknown>) => T;
}

/**
 * A list that is loaded once per logged-in user and then kept up to date:
 * by live updates from the database, by local changes right after a save,
 * and by a quiet re-read when the user comes back to the tab.
 *
 * `load` and `mapRow` must be defined outside the component, so they never change.
 */
export function useLiveList<T extends Pick<Student, 'id' | 'lastName'>>({ table, load, mapRow }: Options<T>) {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const { user } = useAuth();
  const userId = user?.id ?? null;

  // The user whose data is held now, and a sequence number for load requests.
  // A response is used only if it belongs to the latest request and that user is
  // still logged in: a slow response from before a logout or an account switch
  // must never fill another user's list.
  const activeUserRef = useRef<string | null>(null);
  const requestSeqRef = useRef(0);
  const localChangesRef = useRef(0);

  const refresh = useCallback(async () => {
    const requestUser = activeUserRef.current;
    if (!requestUser) return; // never query without a login
    const seq = ++requestSeqRef.current;
    const isCurrent = () => requestSeqRef.current === seq && activeUserRef.current === requestUser;
    try {
      setLoading(true);
      setError('');
      const data = await load();
      if (!isCurrent()) return;
      setItems(data);
      setLastUpdated(new Date());
    } catch (err) {
      if (!isCurrent()) return;
      setError(loadErrorMessage(err));
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [load]);

  // ── Changes made on this screen, shown without waiting for the database ──

  const updateLocal = useCallback((updated: T) => {
    localChangesRef.current++;
    setItems((prev) => replaceItem(prev, updated));
    setLastUpdated(new Date());
  }, []);

  const removeLocal = useCallback((id: string) => {
    localChangesRef.current++;
    setItems((prev) => prev.filter((item) => item.id !== id));
    setLastUpdated(new Date());
  }, []);

  const addLocal = useCallback((added: T) => {
    localChangesRef.current++;
    setItems((prev) => insertItem(prev, added));
    setLastUpdated(new Date());
  }, []);

  // ── First load after login, and clearing on logout ──

  useEffect(() => {
    if (!userId) {
      activeUserRef.current = null;
      requestSeqRef.current++; // a request still on its way is ignored
      setItems([]);
      setError('');
      return;
    }
    if (activeUserRef.current === userId) return; // StrictMode runs effects twice
    activeUserRef.current = userId;
    refresh();
  }, [userId, refresh]);

  // ── Quiet re-read when coming back to the tab: a screen left open would show old data ──

  useEffect(() => {
    if (!userId) return;
    let lastRead = Date.now();
    const onVisible = async () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastRead < QUIET_REFRESH_MS) return;
      lastRead = Date.now();
      const seq = requestSeqRef.current;
      const changes = localChangesRef.current;
      try {
        const data = await load();
        // dropped if something was saved, reloaded or logged out in the meantime
        if (activeUserRef.current !== userId || requestSeqRef.current !== seq || localChangesRef.current !== changes) return;
        setItems(data);
        setLastUpdated(new Date());
      } catch {
        // offline: keep what is on screen
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [userId, load]);

  // ── Live updates: changes made by other users ──

  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`${table}-realtime-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table }, (payload) => {
        if (activeUserRef.current !== userId) return; // an event for a previous login
        if (payload.eventType === 'INSERT') {
          const added = mapRow(payload.new);
          setItems((prev) => insertItem(prev, added));
        } else if (payload.eventType === 'UPDATE') {
          const updated = mapRow(payload.new);
          setItems((prev) => replaceItem(prev, updated));
        } else {
          const deletedId = payload.old.id;
          setItems((prev) => prev.filter((item) => item.id !== deletedId));
        }
        setLastUpdated(new Date());
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [userId, table, mapRow]);

  return { items, loading, error, lastUpdated, refresh, updateLocal, removeLocal, addLocal };
}

function replaceItem<T extends { id: string }>(items: T[], updated: T): T[] {
  return items.map((item) => (item.id === updated.id ? updated : item));
}

/** Adds in alphabetical order, or replaces the item if it is already there. */
function insertItem<T extends Pick<Student, 'id' | 'lastName'>>(items: T[], added: T): T[] {
  return [...items.filter((item) => item.id !== added.id), added]
    .sort((a, b) => (a.lastName || '').localeCompare(b.lastName || '', 'he'));
}
