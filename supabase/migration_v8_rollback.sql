-- Rollback for migration_v8_monthly_age_update.sql
-- Removes the functions. The cron job "monthly-age-update" is left as it was
-- (it will fail again, as before v8). Ages already updated are NOT reverted;
-- the old values are in public.monthly_age_updates (old_age) if ever needed.
DROP FUNCTION IF EXISTS public.process_monthly_age_update(date);
DROP FUNCTION IF EXISTS public._age_months_on(date, date);
DROP FUNCTION IF EXISTS public._parse_birth_date(text);
DROP FUNCTION IF EXISTS public._months_to_age(int);
DROP FUNCTION IF EXISTS public._age_to_months(text);
-- optional, only if the log is no longer wanted:
-- DROP TABLE IF EXISTS public.monthly_age_updates;
