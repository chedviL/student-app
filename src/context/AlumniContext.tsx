import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import type { Alumni } from "../types/student";
import { loadErrorMessage } from "../utils/dbErrors";
import { getAlumni } from "../api/alumniApi";
import { supabase } from "../lib/supabaseClient";
import { useAuth } from "./AuthContext";

// ─── Types ────────────────────────────────────────────────────────────────────

interface AlumniState {
  alumni: Alumni[];
  loading: boolean;
  error: string;
  lastUpdated: Date | null;
  refresh: () => Promise<void>;
  updateLocal: (updated: Alumni) => void;
  addLocal: (alumnus: Alumni) => void;
}

// ─── Context ──────────────────────────────────────────────────────────────────

const AlumniContext = createContext<AlumniState | null>(null);

// ─── Helper: map a raw Supabase realtime row → Alumni ────────────────────────

// מחרוזת בטוחה — שומר אפסים מובילים (חשוב למספרי טלפון)
function s(val: unknown): string {
  if (val === null || val === undefined) return "";
  return String(val);
}

function mapRow(row: Record<string, unknown>): Alumni {
  return {
    id: s(row.id),
    firstName: s(row.first_name),
    lastName: s(row.last_name),
    fullName: s(row.full_name),
    className: s(row.class_name),
    community: s(row.community),
    hebrewDate: s(row.hebrew_date),
    gregorianDate: s(row.gregorian_date),
    age: s(row.age),
    passportOrId: s(row.passport_or_id),
    fatherId: s(row.father_id),
    homePhone: s(row.home_phone),
    fatherPhone: s(row.father_phone),
    motherPhone: s(row.mother_phone),
    contactPhone: s(row.contact_phone),
    fatherName: s(row.father_name),
    motherName: s(row.mother_name),
    city: s(row.city),
    street: s(row.street),
    contactAddress: s(row.contact_address),
    email: s(row.email),
    fax: s(row.fax),
    tuition: s(row.tuition),
    tuitionRank: s(row.tuition_rank),
    tuitionCurrency: row.tuition_currency != null ? String(row.tuition_currency) : null,
    siblings: s(row.siblings),
    tuitionStartDate: row.tuition_start_date != null ? String(row.tuition_start_date) : null,
    dueDateNote: s(row.due_date_note),
    paymentMethod: s(row.payment_method),
    paymentStatusNotes: s(row.payment_status_notes),
    finish241023: s(row.finish_241023),
    endOfYear: s(row.end_of_year),
    credit: s(row.credit),
    bankTransfer: s(row.bank_transfer),
    boarding: s(row.boarding),
    education: s(row.education),
    educationType: s(row.education_type),
    religion: s(row.religion),
    religionStudies: s(row.religion_studies),
    alumniPhone: s(row.alumni_phone),
    // שדה ייחודי לבוגרים
    isEngaged: "is_engaged" in row ? row.is_engaged === true : undefined,
    weddingDate: "wedding_date" in row ? (row.wedding_date ? String(row.wedding_date) : null) : undefined,
    graduatedAt: s(row.graduated_at),
  };
}

// ─── Provider ─────────────────────────────────────────────────────────────────

export function AlumniProvider({ children }: { children: ReactNode }) {
  const [alumni, setAlumni] = useState<Alumni[]>([]);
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
      const data = await getAlumni();
      if (!isCurrent()) return;                    // stale: user changed / newer request
      setAlumni(data);
      setLastUpdated(new Date());
    } catch (err) {
      if (!isCurrent()) return;
      setError(loadErrorMessage(err));
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, []);

  // עדכון מיידי של בוגר אחד ב-state (ללא המתנה ל-Realtime)
  const updateLocal = useCallback((updated: Alumni) => {
    localChangesRef.current++;
    setAlumni((prev) =>
      prev.map((a) => (a.id === updated.id ? updated : a))
    );
    setLastUpdated(new Date());
  }, []);

  // הוספה מיידית של בוגר חדש ל-state
  const addLocal = useCallback((alumnus: Alumni) => {
    localChangesRef.current++;
    setAlumni((prev) => {
      const next = [...prev.filter((x) => x.id !== alumnus.id), alumnus];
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
      setAlumni([]);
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
        const data = await getAlumni();
        // dropped if something was saved, reloaded or logged out in the meantime
        if (activeUserRef.current !== userId || requestSeqRef.current !== seq || localChangesRef.current !== changes) return;
        setAlumni(data);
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
      .channel(`alumni-realtime-${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "alumni" },
        (payload) => {
          if (!isCurrent()) return;               // event for a previous session
          const { eventType, new: newRow, old: oldRow } = payload;

          if (eventType === "INSERT") {
            const inserted = mapRow(newRow as Record<string, unknown>);
            setAlumni((prev) => {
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
            setAlumni((prev) =>
              prev.map((a) => (a.id === updated.id ? updated : a))
            );
            setLastUpdated(new Date());
          }

          if (eventType === "DELETE") {
            const deletedId = (oldRow as Record<string, unknown>).id as string;
            setAlumni((prev) => prev.filter((a) => a.id !== deletedId));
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
    <AlumniContext.Provider
      value={{ alumni, loading, error, lastUpdated, refresh, updateLocal, addLocal }}
    >
      {children}
    </AlumniContext.Provider>
  );
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useAlumni(): AlumniState {
  const ctx = useContext(AlumniContext);
  if (!ctx) {
    throw new Error("useAlumni must be used inside <AlumniProvider>");
  }
  return ctx;
}
