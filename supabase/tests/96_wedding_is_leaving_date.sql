-- migration v10: the wedding date is always the leaving date
\i supabase/tests/assert.sql

INSERT INTO auth.users (id, email) VALUES ('96000000-0000-0000-0000-0000000000aa', 'secretary@example.test');
INSERT INTO students (id, first_name, last_name, passport_or_id, tuition, tuition_rank, tuition_currency, tuition_start_date) VALUES
 ('96000000-0000-0000-0000-000000000001', 'א', 'חתן',        '960000001', '1000', 'אשראי', 'ILS', '2026-08-20'),
 ('96000000-0000-0000-0000-000000000002', 'ב', 'עוזב-רגיל',  '960000002', '1000', 'אשראי', 'ILS', '2026-08-20'),
 ('96000000-0000-0000-0000-000000000003', 'ג', 'חתן-מאוחר',  '960000003', '1000', 'אשראי', 'ILS', '2026-08-20');
CREATE TEMP VIEW s1 AS SELECT * FROM students WHERE id = '96000000-0000-0000-0000-000000000001';

-- as the app
SELECT set_config('request.jwt.claim.role', 'authenticated', false),
       set_config('request.jwt.claim.sub', '96000000-0000-0000-0000-0000000000aa', false);
SET ROLE authenticated;
UPDATE students SET is_engaged = true, wedding_date = '2027-01-15' WHERE id = '96000000-0000-0000-0000-000000000001';
RESET ROLE;
SELECT pg_temp.eq((SELECT planned_graduation_date FROM s1), DATE '2027-01-15', 'wedding date sets the leaving date (as the app)');

UPDATE students SET wedding_date = '2027-01-10' WHERE id = '96000000-0000-0000-0000-000000000001';
SELECT pg_temp.eq((SELECT planned_graduation_date FROM s1), DATE '2027-01-10', 'changing the wedding date moves the leaving date');

UPDATE students SET planned_graduation_date = '2027-03-01' WHERE id = '96000000-0000-0000-0000-000000000001';
SELECT pg_temp.eq((SELECT planned_graduation_date FROM s1), DATE '2027-01-10', 'a different leaving date cannot be set while engaged with a date');
UPDATE students SET planned_graduation_date = NULL WHERE id = '96000000-0000-0000-0000-000000000001';
SELECT pg_temp.eq((SELECT planned_graduation_date FROM s1), DATE '2027-01-10', 'leaving date cannot be cancelled while the wedding date is set');
UPDATE students SET city = 'בני ברק' WHERE id = '96000000-0000-0000-0000-000000000001';
SELECT pg_temp.eq((SELECT planned_graduation_date FROM s1), DATE '2027-01-10', 'unrelated edit keeps it');

UPDATE students SET wedding_date = NULL WHERE id = '96000000-0000-0000-0000-000000000001';
SELECT pg_temp.eq((SELECT planned_graduation_date FROM s1), NULL::date, 'clearing the wedding date clears the leaving date');
UPDATE students SET wedding_date = '2027-01-12' WHERE id = '96000000-0000-0000-0000-000000000001';
UPDATE students SET is_engaged = false, wedding_date = NULL WHERE id = '96000000-0000-0000-0000-000000000001';
SELECT pg_temp.eq((SELECT planned_graduation_date FROM s1), NULL::date, 'removing the engagement clears the leaving date');

-- a regular planned leaving (not engaged) is untouched
UPDATE students SET planned_graduation_date = '2027-02-01' WHERE id = '96000000-0000-0000-0000-000000000002';
UPDATE students SET city = 'ירושלים', is_engaged = false WHERE id = '96000000-0000-0000-0000-000000000002';
SELECT pg_temp.eq((SELECT planned_graduation_date FROM students WHERE id = '96000000-0000-0000-0000-000000000002'), DATE '2027-02-01', 'regular leaving date untouched');
UPDATE students SET is_engaged = true WHERE id = '96000000-0000-0000-0000-000000000002';
SELECT pg_temp.eq((SELECT planned_graduation_date FROM students WHERE id = '96000000-0000-0000-0000-000000000002'), DATE '2027-02-01', 'engaged without a date keeps his leaving date');
UPDATE students SET is_engaged = false WHERE id = '96000000-0000-0000-0000-000000000002';
SELECT pg_temp.eq((SELECT planned_graduation_date FROM students WHERE id = '96000000-0000-0000-0000-000000000002'), DATE '2027-02-01', 'un-engaging without a date keeps his leaving date');

-- new student entered as engaged with a date
INSERT INTO students (id, last_name, passport_or_id, is_engaged, wedding_date)
VALUES ('96000000-0000-0000-0000-000000000004', 'חדש', '960000004', true, '2027-05-05');
SELECT pg_temp.eq((SELECT planned_graduation_date FROM students WHERE id = '96000000-0000-0000-0000-000000000004'), DATE '2027-05-05', 'new engaged student gets the leaving date');

-- the daily job moves him on his wedding day; tuition follows the usual 21st rule
-- (tuition can only run for the current month, so the dates are in this month)
SELECT date_trunc('month', current_date)::date AS m \gset
SELECT (:'m'::date + 14) AS d15, (:'m'::date + 24) AS d25, (:'m'::date + 13) AS d14 \gset
UPDATE students SET is_engaged = true, wedding_date = :'d15' WHERE id = '96000000-0000-0000-0000-000000000001';
UPDATE students SET is_engaged = true, wedding_date = :'d25' WHERE id = '96000000-0000-0000-0000-000000000003';
SELECT pg_temp.eq((SELECT count(*) FROM process_scheduled_graduations(:'d14') x WHERE x.student_id IN ('96000000-0000-0000-0000-000000000001','96000000-0000-0000-0000-000000000003'))::int, 0, 'day before the wedding: stays');
SELECT pg_temp.eq((SELECT status FROM process_scheduled_graduations(:'d15') x WHERE x.student_id = '96000000-0000-0000-0000-000000000001'), 'moved', 'wedding day: moved to alumni');
SELECT pg_temp.eq((SELECT graduated_at FROM alumni WHERE id = '96000000-0000-0000-0000-000000000001'), (:'d15' || ' 00:00:00+00')::timestamptz, 'leaving date in alumni = wedding date');
SELECT pg_temp.eq((SELECT is_engaged::text || '|' || wedding_date::text FROM alumni WHERE id = '96000000-0000-0000-0000-000000000001'), 'true|' || :'d15', 'wedding data kept in alumni');
SELECT pg_temp.check((SELECT count(*) FROM process_monthly_tuition(:'m') x) >= 0, 'this month''s tuition run');
SELECT pg_temp.eq((SELECT count(*) FROM tuition_transactions WHERE student_id = '96000000-0000-0000-0000-000000000001' AND billing_month = :'m' AND transaction_type = 'monthly_charge')::int, 0,
       'wedding on the 15th: not charged for that month');
SELECT pg_temp.eq((SELECT count(*) FROM tuition_transactions WHERE student_id = '96000000-0000-0000-0000-000000000003' AND billing_month = :'m' AND transaction_type = 'monthly_charge')::int, 1,
       'wedding on the 25th: charged for that month');
SELECT pg_temp.eq((SELECT status FROM process_scheduled_graduations(:'d25') x WHERE x.student_id = '96000000-0000-0000-0000-000000000003'), 'moved', 'late wedding: moved on his day');

-- permissions
SELECT pg_temp.check(NOT has_function_privilege('authenticated', 'public._students_wedding_is_leaving_date()', 'EXECUTE'), 'trigger function closed to the app');
SELECT pg_temp.check(NOT has_function_privilege('anon', 'public._students_wedding_is_leaving_date()', 'EXECUTE'), 'trigger function closed to anon');

-- rollback: the link stops, nothing else breaks
\i supabase/migration_v10_rollback.sql
UPDATE students SET is_engaged = true, wedding_date = '2027-06-01' WHERE id = '96000000-0000-0000-0000-000000000002';
SELECT pg_temp.eq((SELECT planned_graduation_date FROM students WHERE id = '96000000-0000-0000-0000-000000000002'), DATE '2027-02-01', 'after rollback: wedding date no longer sets the leaving date');
\i supabase/migration_v10_wedding_is_leaving_date.sql
UPDATE students SET wedding_date = '2027-06-02' WHERE id = '96000000-0000-0000-0000-000000000002';
SELECT pg_temp.eq((SELECT planned_graduation_date FROM students WHERE id = '96000000-0000-0000-0000-000000000002'), DATE '2027-06-02', 're-applied: works again');
