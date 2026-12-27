-- v12: keep the "דתות" fields when a student moves to alumni.
-- Until now the alumni table had no such columns, so the value was deleted with the student.
-- Adds two empty columns and copies them in _move_student_to_alumni. Changes no existing row.
BEGIN;

ALTER TABLE public.alumni ADD COLUMN IF NOT EXISTS religion text;
ALTER TABLE public.alumni ADD COLUMN IF NOT EXISTS religion_studies text;

CREATE OR REPLACE FUNCTION public._move_student_to_alumni(p_student_id uuid, p_graduated_on date, p_source text)
 RETURNS alumni
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    religion, religion_studies,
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
    s.religion, s.religion_studies,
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
$function$;

COMMIT;

SELECT 'הותקן בהצלחה' AS "תוצאה";
