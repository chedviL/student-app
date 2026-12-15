-- ============================================================================
-- MIGRATION v8: monthly age update that actually runs
-- ----------------------------------------------------------------------------
-- Problem found 15.12.2026: the cron job "monthly-age-update" (0 0 1 * *) calls
-- public.process_monthly_age_update(), but that function was never created in
-- production. The job failed on 1.9, 1.10, 1.11 and 1.12, so ages are 2-4
-- months behind.
--
-- This migration creates that function (the cron job itself is NOT changed).
-- Age format stays "years.months" text: "17", "17.1" ... "17.11", "18".
--
-- Rules, per student, at most once per (Israel) calendar month:
--   * valid birth date (gregorian_date "DD/MM/YYYY" or "YYYY-MM-DD"):
--       new age = exact age on the run date.
--       Applied only if it is 0..6 months ahead of the stored age; anything
--       else (age goes backwards, or jumps > 6 months) is NOT changed and is
--       logged as 'needs_review' for a person to check.
--   * no valid birth date but a valid stored age: + 1 month.
--   * neither: skipped (logged as 'skipped').
-- Every decision is written to public.monthly_age_updates (old/new age).
-- Re-running in the same month changes nothing.
--
-- Running it does NOT update anything by itself; ages change only when
-- process_monthly_age_update() is called (by the cron on the 1st, or once by
-- hand to catch up the missed months).
-- Re-runnable. Rollback: migration_v8_rollback.sql
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.monthly_age_updates (
  id bigserial PRIMARY KEY,
  update_date date NOT NULL,           -- first day of the Israel month
  student_id uuid NOT NULL,
  old_age text,
  new_age text,
  created_at timestamptz DEFAULT now(),
  UNIQUE (update_date, student_id)
);
ALTER TABLE public.monthly_age_updates ADD COLUMN IF NOT EXISTS run_date date;
ALTER TABLE public.monthly_age_updates ADD COLUMN IF NOT EXISTS method text;
ALTER TABLE public.monthly_age_updates ADD COLUMN IF NOT EXISTS status text;
ALTER TABLE public.monthly_age_updates ADD COLUMN IF NOT EXISTS note text;

ALTER TABLE public.monthly_age_updates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS monthly_age_updates_read ON public.monthly_age_updates;
CREATE POLICY monthly_age_updates_read ON public.monthly_age_updates
  FOR SELECT USING (auth.role() = 'authenticated');
REVOKE ALL ON public.monthly_age_updates FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.monthly_age_updates FROM authenticated;
GRANT SELECT ON public.monthly_age_updates TO authenticated;

-- "17.10" -> 214 months; NULL when not a valid age
CREATE OR REPLACE FUNCTION public._age_to_months(p_age text)
RETURNS int LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE v_y int; v_m int;
BEGIN
  IF p_age IS NULL OR btrim(p_age) !~ '^\d{1,3}(\.\d{1,2})?$' THEN RETURN NULL; END IF;
  v_y := split_part(btrim(p_age), '.', 1)::int;
  v_m := coalesce(nullif(split_part(btrim(p_age), '.', 2), '')::int, 0);
  IF v_m > 11 THEN RETURN NULL; END IF;
  RETURN v_y * 12 + v_m;
END $$;

-- 214 -> "17.10", 216 -> "18"
CREATE OR REPLACE FUNCTION public._months_to_age(p_months int)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE WHEN p_months IS NULL THEN NULL
              WHEN p_months % 12 = 0 THEN (p_months / 12)::text
              ELSE (p_months / 12)::text || '.' || (p_months % 12)::text END
$$;

-- "DD/MM/YYYY" or "YYYY-MM-DD" -> date; NULL when invalid or implausible
CREATE OR REPLACE FUNCTION public._parse_birth_date(p_text text)
RETURNS date LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE v text := btrim(coalesce(p_text, '')); v_d date;
BEGIN
  BEGIN
    IF v ~ '^\d{1,2}/\d{1,2}/\d{4}$' THEN
      v_d := make_date(split_part(v,'/',3)::int, split_part(v,'/',2)::int, split_part(v,'/',1)::int);
    ELSIF v ~ '^\d{4}-\d{2}-\d{2}$' THEN
      v_d := v::date;
    ELSE
      RETURN NULL;
    END IF;
  EXCEPTION WHEN others THEN
    RETURN NULL;                     -- e.g. 31/02/2008
  END;
  IF v_d < DATE '1900-01-01' THEN RETURN NULL; END IF;
  RETURN v_d;
END $$;

-- completed months between birth date and p_on
CREATE OR REPLACE FUNCTION public._age_months_on(p_birth date, p_on date)
RETURNS int LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE WHEN p_birth IS NULL OR p_birth > p_on THEN NULL
    ELSE (extract(year FROM age(p_on, p_birth)) * 12 + extract(month FROM age(p_on, p_birth)))::int END
$$;

CREATE OR REPLACE FUNCTION public.process_monthly_age_update(p_today date DEFAULT NULL)
RETURNS TABLE(student_id uuid, old_age text, new_age text, method text, status text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_today  date := coalesce(p_today, (now() AT TIME ZONE 'Asia/Jerusalem')::date);
  v_month  date := date_trunc('month', v_today)::date;
  r        record;
  v_old_m  int;
  v_bd_m   int;
  v_new_m  int;
  v_method text;
  v_status text;
  v_note   text;
  v_new    text;
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtext('process_monthly_age_update')) THEN
    RAISE NOTICE 'process_monthly_age_update already running — skipped';
    RETURN;
  END IF;

  FOR r IN
    SELECT s.id, s.age, s.gregorian_date
    FROM public.students s
    WHERE NOT EXISTS (SELECT 1 FROM public.monthly_age_updates m
                      WHERE m.student_id = s.id AND m.update_date = v_month)
    ORDER BY s.id
    FOR UPDATE OF s
  LOOP
    v_old_m := public._age_to_months(r.age);
    v_bd_m  := public._age_months_on(public._parse_birth_date(r.gregorian_date), v_today);
    v_new := r.age; v_note := NULL;

    IF v_bd_m IS NOT NULL THEN
      v_method := 'birth_date';
      IF v_old_m IS NULL OR (v_bd_m - v_old_m) BETWEEN 0 AND 6 THEN
        v_new := public._months_to_age(v_bd_m);
        v_status := CASE WHEN v_new IS NOT DISTINCT FROM r.age THEN 'unchanged' ELSE 'updated' END;
      ELSE
        v_status := 'needs_review';
        v_note := 'age by birth date would be ' || public._months_to_age(v_bd_m)
                  || ' (' || (v_bd_m - v_old_m) || ' months difference)';
      END IF;
    ELSIF v_old_m IS NOT NULL THEN
      v_method := 'plus_one_month';
      v_new := public._months_to_age(v_old_m + 1);
      v_status := 'updated';
    ELSE
      v_method := 'none';
      v_status := 'skipped';
      v_note := 'no valid birth date and no valid age';
    END IF;

    IF v_status = 'updated' THEN
      UPDATE public.students SET age = v_new, updated_at = now() WHERE id = r.id;
    END IF;

    INSERT INTO public.monthly_age_updates
      (update_date, run_date, student_id, old_age, new_age, method, status, note)
    VALUES (v_month, v_today, r.id, r.age, v_new, v_method, v_status, v_note);

    student_id := r.id; old_age := r.age; new_age := v_new; method := v_method; status := v_status;
    RETURN NEXT;
  END LOOP;
END $$;

REVOKE ALL ON FUNCTION public.process_monthly_age_update(date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._age_to_months(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._months_to_age(int) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._parse_birth_date(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._age_months_on(date, date) FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.process_monthly_age_update(date) IS
  'Monthly age update (cron monthly-age-update, 1st of month). Once per Israel month per student; logs every decision in monthly_age_updates.';
