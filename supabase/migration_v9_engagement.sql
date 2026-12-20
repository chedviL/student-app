-- ============================================================================
-- MIGRATION v9: engagement and wedding date
-- ----------------------------------------------------------------------------
-- Request from the secretaries (20.12.2026): mark a student as engaged and keep
-- the wedding date, to help with arranging rooms.
--
--   students.is_engaged   boolean NOT NULL DEFAULT false
--   students.wedding_date date (nullable)
--   alumni: the same two columns, so the data stays when a student graduates.
--   _move_student_to_alumni (from v7) now also copies the two columns.
--
-- Adds columns only: no existing row changes (every student starts as
-- "not engaged", no wedding date). No effect on tuition.
-- Requires v7. Re-runnable. Rollback: migration_v9_rollback.sql
-- ============================================================================

ALTER TABLE public.students ADD COLUMN IF NOT EXISTS is_engaged boolean NOT NULL DEFAULT false;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS wedding_date date;
ALTER TABLE public.alumni   ADD COLUMN IF NOT EXISTS is_engaged boolean NOT NULL DEFAULT false;
ALTER TABLE public.alumni   ADD COLUMN IF NOT EXISTS wedding_date date;

CREATE INDEX IF NOT EXISTS students_wedding_date_idx
  ON public.students (wedding_date) WHERE is_engaged;

-- move-to-alumni: same as v7 plus the two new columns ------------------------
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
    is_engaged, wedding_date,
    graduated_at
  ) VALUES (
    s.id, s.first_name, s.last_name, s.full_name, s.class_name, s.community,
    s.hebrew_date, s.gregorian_date, s.age, s.passport_or_id, s.father_id,
    s.home_phone, s.father_phone, s.mother_phone, s.contact_phone,
    s.father_name, s.mother_name, s.city, s.street, s.contact_address, s.email, s.fax,
    s.tuition, s.tuition_rank, s.tuition_currency, s.tuition_start_date::text, s.siblings,
    s.due_date_note, s.payment_method, s.payment_status_notes, s.finish_241023,
    s.end_of_year, s.credit, s.bank_transfer, s.boarding, s.education, s.education_type,
    s.is_engaged, s.wedding_date,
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
