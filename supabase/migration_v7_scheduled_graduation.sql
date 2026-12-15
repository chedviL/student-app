-- ════════════════════════════════════════════════════════════════════════════
-- Migration v7 — scheduled graduation (future leaving date)
--
-- Request (secretary, 15.12.2026): set a leaving date that has not arrived yet;
-- the student stays in the regular list until that date and then moves to the
-- alumni list automatically.
--
-- What this adds:
--   1. students.planned_graduation_date (date, nullable). Setting / clearing it
--      is an ordinary update from the app (existing RLS applies).
--   2. graduation_log: one row per move (manual or scheduled, moved or failed).
--   3. Moving a student is now ONE database transaction (insert into alumni +
--      delete from students), done by the server:
--        graduate_student(p_student_id, p_graduated_on) — called by the app for
--        "leave now"; replaces the client-side insert-then-delete, which could
--        stop half way, and which did not copy tuition_currency (graduates then
--        showed "no currency" and their balance was hidden).
--        process_scheduled_graduations(p_today) — called daily by pg_cron; moves
--        every student whose planned date is today or earlier (Israel date).
--   4. pg_cron job "daily-scheduled-graduations" at 22:05 UTC
--      (00:05 Israel in winter, 01:05 in summer). It always runs before the
--      monthly tuition job (21st, 02:00 UTC), so a student leaving on the 21st
--      or earlier is not charged for that month; leaving on the 22nd or later
--      he is still in the list on the 21st and is charged, exactly as when the
--      secretary moves him by hand on that day.
--
-- Safe to run more than once. Does not change any existing row.
-- Rollback: migration_v7_rollback.sql
-- ════════════════════════════════════════════════════════════════════════════

BEGIN;

-- 1. Column ---------------------------------------------------------------------
ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS planned_graduation_date date;

COMMENT ON COLUMN public.students.planned_graduation_date IS
  'Future leaving date. On that date (Israel time) the daily job moves the student to alumni with graduated_at = this date.';

CREATE INDEX IF NOT EXISTS students_planned_graduation_date_idx
  ON public.students (planned_graduation_date)
  WHERE planned_graduation_date IS NOT NULL;

-- 2. Log ------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.graduation_log (
  id             bigserial PRIMARY KEY,
  student_id     uuid        NOT NULL,
  student_name   text,
  passport_or_id text,
  graduated_on   date        NOT NULL,
  source         text        NOT NULL CHECK (source IN ('manual', 'scheduled')),
  status         text        NOT NULL CHECK (status IN ('moved', 'failed')),
  error          text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  created_by     uuid        -- auth.uid() for the app; NULL for cron
);
CREATE INDEX IF NOT EXISTS graduation_log_created_at_idx ON public.graduation_log (created_at DESC);

ALTER TABLE public.graduation_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "allow read" ON public.graduation_log;
CREATE POLICY "allow read" ON public.graduation_log
  FOR SELECT USING (auth.role() = 'authenticated');
REVOKE ALL ON public.graduation_log FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.graduation_log FROM authenticated;
GRANT SELECT ON public.graduation_log TO authenticated;

-- 3a. Core move (internal) -------------------------------------------------------
-- Copies every column the two tables share, deletes the student, logs. Raises on
-- any problem so the caller's transaction leaves both tables untouched.
CREATE OR REPLACE FUNCTION public._move_student_to_alumni(
  p_student_id   uuid,
  p_graduated_on date,
  p_source       text
)
RETURNS public.alumni
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  s public.students%ROWTYPE;
  a public.alumni%ROWTYPE;
BEGIN
  IF p_graduated_on IS NULL THEN
    RAISE EXCEPTION 'graduation date is required';
  END IF;

  SELECT * INTO s FROM public.students WHERE id = p_student_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'התלמיד לא נמצא' USING ERRCODE = 'no_data_found';
  END IF;

  INSERT INTO public.alumni (
    id, first_name, last_name, full_name, class_name, community,
    hebrew_date, gregorian_date, age, passport_or_id, father_id,
    home_phone, father_phone, mother_phone, contact_phone,
    father_name, mother_name, city, street, contact_address, email, fax,
    tuition, tuition_rank, tuition_currency, tuition_start_date, siblings,
    due_date_note, payment_method, payment_status_notes, finish_241023,
    end_of_year, credit, bank_transfer, boarding, education, education_type,
    graduated_at
  ) VALUES (
    s.id, s.first_name, s.last_name, s.full_name, s.class_name, s.community,
    s.hebrew_date, s.gregorian_date, s.age, s.passport_or_id, s.father_id,
    s.home_phone, s.father_phone, s.mother_phone, s.contact_phone,
    s.father_name, s.mother_name, s.city, s.street, s.contact_address, s.email, s.fax,
    s.tuition, s.tuition_rank, s.tuition_currency, s.tuition_start_date::text, s.siblings,
    s.due_date_note, s.payment_method, s.payment_status_notes, s.finish_241023,
    s.end_of_year, s.credit, s.bank_transfer, s.boarding, s.education, s.education_type,
    -- same storage as the app has always used: midnight UTC of the leaving day
    (p_graduated_on::text || ' 00:00:00+00')::timestamptz
  )
  RETURNING * INTO a;

  DELETE FROM public.students WHERE id = p_student_id;

  INSERT INTO public.graduation_log (student_id, student_name, passport_or_id, graduated_on, source, status, created_by)
  VALUES (s.id, trim(coalesce(s.last_name, '') || ' ' || coalesce(s.first_name, '')), s.passport_or_id,
          p_graduated_on, p_source, 'moved', auth.uid());

  RETURN a;
END;
$$;

REVOKE ALL ON FUNCTION public._move_student_to_alumni(uuid, date, text) FROM PUBLIC, anon, authenticated;

-- 3b. "Leave now" from the app ----------------------------------------------------
CREATE OR REPLACE FUNCTION public.graduate_student(
  p_student_id   uuid,
  p_graduated_on date DEFAULT NULL
)
RETURNS public.alumni
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF coalesce(auth.role(), '') NOT IN ('authenticated', 'service_role') THEN
    RAISE EXCEPTION 'not allowed' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN public._move_student_to_alumni(
    p_student_id,
    coalesce(p_graduated_on, (now() AT TIME ZONE 'Asia/Jerusalem')::date),
    'manual'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.graduate_student(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.graduate_student(uuid, date) TO authenticated, service_role;

-- 3c. Daily job -------------------------------------------------------------------
-- Each student is moved in its own sub-transaction: one failure (for example an
-- ID that already exists in alumni) is logged and does not stop the others.
-- A failed student stays in the list with his planned date, so the next run
-- retries him and the overdue check below shows him.
CREATE OR REPLACE FUNCTION public.process_scheduled_graduations(
  p_today date DEFAULT NULL
)
RETURNS TABLE (student_id uuid, student_name text, graduated_on date, status text, error text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_today date := coalesce(p_today, (now() AT TIME ZONE 'Asia/Jerusalem')::date);
  r record;
BEGIN
  -- one run at a time (cron retry + manual run)
  IF NOT pg_try_advisory_xact_lock(hashtext('process_scheduled_graduations')) THEN
    RAISE NOTICE 'another run is in progress — skipped';
    RETURN;
  END IF;

  FOR r IN
    SELECT s.id, s.planned_graduation_date AS d, s.passport_or_id AS pid,
           trim(coalesce(s.last_name, '') || ' ' || coalesce(s.first_name, '')) AS name
    FROM public.students s
    WHERE s.planned_graduation_date IS NOT NULL
      AND s.planned_graduation_date <= v_today
    ORDER BY s.planned_graduation_date, s.id
  LOOP
    BEGIN
      PERFORM public._move_student_to_alumni(r.id, r.d, 'scheduled');
      student_id := r.id; student_name := r.name; graduated_on := r.d; status := 'moved'; error := NULL;
    EXCEPTION WHEN OTHERS THEN
      INSERT INTO public.graduation_log (student_id, student_name, passport_or_id, graduated_on, source, status, error)
      VALUES (r.id, r.name, r.pid, r.d, 'scheduled', 'failed', SQLERRM);
      student_id := r.id; student_name := r.name; graduated_on := r.d; status := 'failed'; error := SQLERRM;
    END;
    RETURN NEXT;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.process_scheduled_graduations(date) FROM PUBLIC, anon, authenticated;

-- 3d. Monitoring: anything that should already have moved ---------------------------
CREATE OR REPLACE FUNCTION public.overdue_scheduled_graduations()
RETURNS TABLE (student_id uuid, student_name text, planned_graduation_date date, last_error text)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT s.id,
         trim(coalesce(s.last_name, '') || ' ' || coalesce(s.first_name, '')),
         s.planned_graduation_date,
         (SELECT l.error FROM public.graduation_log l
           WHERE l.student_id = s.id AND l.status = 'failed'
           ORDER BY l.created_at DESC LIMIT 1)
  FROM public.students s
  WHERE s.planned_graduation_date < (now() AT TIME ZONE 'Asia/Jerusalem')::date
  ORDER BY s.planned_graduation_date;
$$;

REVOKE ALL ON FUNCTION public.overdue_scheduled_graduations() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.overdue_scheduled_graduations() TO authenticated, service_role;

COMMIT;

-- 4. Daily schedule (only where pg_cron exists — i.e. in Supabase) ------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'daily-scheduled-graduations';
    PERFORM cron.schedule(
      'daily-scheduled-graduations',
      '5 22 * * *',
      'select * from public.process_scheduled_graduations();'
    );
  END IF;
END $$;

-- ── Verify after running (read only) ────────────────────────────────────────────
-- select column_name, data_type from information_schema.columns
--   where table_name = 'students' and column_name = 'planned_graduation_date';   -- 1 row, date
-- select jobname, schedule, active from cron.job where jobname = 'daily-scheduled-graduations';  -- 5 22 * * *, true
-- select * from public.overdue_scheduled_graduations();                          -- 0 rows
