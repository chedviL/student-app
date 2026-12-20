-- Rollback for migration_v10_wedding_is_leaving_date.sql
-- Leaving dates already set from a wedding date stay as they are (they can be
-- changed or cancelled from the "עזב" dialog after the app is reverted).
DROP TRIGGER IF EXISTS trg_students_wedding_is_leaving_date ON public.students;
DROP FUNCTION IF EXISTS public._students_wedding_is_leaving_date();
