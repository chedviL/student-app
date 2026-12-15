-- Rollback for migration v7 (scheduled graduation).
-- Revert the app first: the app's "leave now" button calls graduate_student().
-- Removes the daily job and the new functions. The column and the log are kept
-- on purpose (dropping them would lose planned dates and history); the last two
-- statements remove them too — run them only if you are sure.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'daily-scheduled-graduations';
  END IF;
END $$;

DROP FUNCTION IF EXISTS public.process_scheduled_graduations(date);
DROP FUNCTION IF EXISTS public.overdue_scheduled_graduations();
DROP FUNCTION IF EXISTS public.graduate_student(uuid, date);
DROP FUNCTION IF EXISTS public._move_student_to_alumni(uuid, date, text);

-- Optional, destructive:
-- ALTER TABLE public.students DROP COLUMN IF EXISTS planned_graduation_date;
-- DROP TABLE IF EXISTS public.graduation_log;
