-- ============================================================================
-- MIGRATION v10: the wedding date is always the leaving date
-- ----------------------------------------------------------------------------
-- Decision 20.12.2026: a student who gets married leaves on his wedding day.
--
-- Trigger on students (BEFORE INSERT/UPDATE):
--   * engaged + wedding date  → planned_graduation_date := wedding_date
--     (always, whatever path wrote the row). The existing daily job
--     (daily-scheduled-graduations) then moves him to alumni on that day.
--   * engagement removed / wedding date cleared, while the leaving date was
--     the wedding date → the leaving date is cleared too.
--   A leaving date for a student who is not engaged (or engaged without a
--   date) is not touched.
--
-- No existing row changes: today nobody is engaged. Requires v7 and v9.
-- Re-runnable. Rollback: migration_v10_rollback.sql
-- ============================================================================

CREATE OR REPLACE FUNCTION public._students_wedding_is_leaving_date()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.is_engaged AND NEW.wedding_date IS NOT NULL THEN
    NEW.planned_graduation_date := NEW.wedding_date;
  ELSIF TG_OP = 'UPDATE'
        AND OLD.is_engaged AND OLD.wedding_date IS NOT NULL
        AND OLD.planned_graduation_date IS NOT DISTINCT FROM OLD.wedding_date THEN
    NEW.planned_graduation_date := NULL;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public._students_wedding_is_leaving_date() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_students_wedding_is_leaving_date ON public.students;
CREATE TRIGGER trg_students_wedding_is_leaving_date
  BEFORE INSERT OR UPDATE ON public.students
  FOR EACH ROW EXECUTE FUNCTION public._students_wedding_is_leaving_date();
