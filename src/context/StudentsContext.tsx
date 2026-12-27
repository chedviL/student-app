import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import type { Student } from "../types/student";
import { getStudents, mapRow } from "../api/studentsApi";
import { supabase } from "../lib/supabaseClient";
import { loadErrorMessage } from "../utils/dbErrors";
import { useAuth } from "./AuthContext";

// ─── Types ────────────────────────────────────────────────────────────────────

interface StudentsState {
  students: Student[];
  loading: boolean;
  error: string;
  lastUpdated: Date | null;
  refresh: () => Promise<void>;
  updateLocal: (updated: Student) => void;
  removeLocal: (id: string) => void;
  addLocal: (student: Student) => void;
}

// ─── Context ──────────────────────────────────────────────────────────────────

const StudentsContext = createContext<StudentsState | null>(null);

// Realtime rows are mapped with the same function as API rows, so no field is
// lost on a live update (the old local copy dropped e.g. the planned leaving date).

// ─── Provider ─────────────────────────────────────────────────────────────────

export function StudentsProvider({ children }: { children: ReactNode }) {
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  // Data is loaded per logged-in user. Loading once at mount (before login) only
  // worked while the table was readable anonymously; with RLS it returns nothing.
  const { user } = useAuth();
  const userId = user?.id ?? null;
  // The user whose data this provider currently holds, and a sequence number for
  // load requests. A response is applied only if it belongs to the LATEST request
  // and that user is still logged in — a slow response started before a logout or
  // an account switch can never repopulate another session's data.
  const activeUserRef = useRef<string | null>(null);
  const requestSeqRef = useRef(0);
  const localChangesRef = useRef(0); // counts local edits, see the quiet refresh below

  const refresh = useCallback(async () => {
    const requestUser = activeUserRef.current;
    if (!requestUser) return;                      // never query without a session
    const seq = ++requestSeqRef.current;
    const isCurrent = () =>
      requestSeqRef.current === seq && activeUserRef.current === requestUser;
    try {
      setLoading(true);
      setError("");
      const data = await getStudents();
      if (!isCurrent()) return;                    // stale: user changed / newer request
      setStudents(data);
      setLastUpdated(new Date());
    } catch (err) {
      if (!isCurrent()) return;
      setError(loadErrorMessage(err));
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, []);

  // עדכון מיידי של תלמיד אחד ב-state (ללא המתנה ל-Realtime)
  const updateLocal = useCallback((updated: Student) => {
    localChangesRef.current++;
    setStudents((prev) =>
      prev.map((s) => (s.id === updated.id ? updated : s))
    );
    setLastUpdated(new Date());
  }, []);

  // הסרה מיידית של תלמיד מה-state (לאחר פעולת "יצא")
  const removeLocal = useCallback((id: string) => {
    localChangesRef.current++;
    setStudents((prev) => prev.filter((s) => s.id !== id));
    setLastUpdated(new Date());
  }, []);

  // הוספה מיידית של תלמיד חדש ל-state
  const addLocal = useCallback((student: Student) => {
    localChangesRef.current++;
    setStudents((prev) => {
      const next = [...prev.filter((x) => x.id !== student.id), student];
      return next.sort((a, b) => (a.lastName || "").localeCompare(b.lastName || "", "he"));
    });
    setLastUpdated(new Date());
  }, []);

  // ── Initial load ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!userId) {
      // logged out (or session not restored yet): drop data and invalidate any
      // request still in flight
      activeUserRef.current = null;
      requestSeqRef.current++;
      setStudents([]);
      setError("");
      return;
    }
    if (activeUserRef.current === userId) return; // StrictMode double-run guard
    activeUserRef.current = userId;
    refresh();
  }, [userId, refresh]);

  // Changes made by other users: re-read quietly when the user comes back to the tab.
  // Without this a screen left open keeps showing (and editing) old data.
  useEffect(() => {
    if (!userId) return;
    let last = Date.now();
    const onVisible = async () => {
      if (document.visibilityState !== "visible" || Date.now() - last < 60_000) return;
      last = Date.now();
      const seq = requestSeqRef.current;
      const changes = localChangesRef.current;
      try {
        const data = await getStudents();
        // dropped if something was saved, reloaded or logged out in the meantime
        if (activeUserRef.current !== userId || requestSeqRef.current !== seq || localChangesRef.current !== changes) return;
        setStudents(data);
        setLastUpdated(new Date());
      } catch {
        /* offline: keep what is on screen */
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [userId]);

  // ── Supabase Realtime subscription ─────────────────────────────────────────
  useEffect(() => {
    if (!userId) return;                         // no subscription without a session
    const isCurrent = () => activeUserRef.current === userId;
    const channel = supabase
      .channel(`students-realtime-${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "students" },
        (payload) => {
          if (!isCurrent()) return;               // event for a previous session
          const { eventType, new: newRow, old: oldRow } = payload;

          if (eventType === "INSERT") {
            const inserted = mapRow(newRow as Record<string, unknown>);
            setStudents((prev) => {
              // insert in correct alphabetical position
              const next = [...prev.filter((x) => x.id !== inserted.id), inserted];
              return next.sort((a, b) =>
                (a.lastName || "").localeCompare(b.lastName || "", "he")
              );
            });
            setLastUpdated(new Date());
          }

          if (eventType === "UPDATE") {
            const updated = mapRow(newRow as Record<string, unknown>);
            setStudents((prev) =>
              prev.map((s) => (s.id === updated.id ? updated : s))
            );
            setLastUpdated(new Date());
          }

          if (eventType === "DELETE") {
            const deletedId = (oldRow as Record<string, unknown>).id as string;
            setStudents((prev) => prev.filter((s) => s.id !== deletedId));
            setLastUpdated(new Date());
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  return (
    <StudentsContext.Provider
      value={{ students, loading, error, lastUpdated, refresh, updateLocal, removeLocal, addLocal }}
    >
      {children}
    </StudentsContext.Provider>
  );
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useStudents(): StudentsState {
  const ctx = useContext(StudentsContext);
  if (!ctx) {
    throw new Error("useStudents must be used inside <StudentsProvider>");
  }
  return ctx;
}
