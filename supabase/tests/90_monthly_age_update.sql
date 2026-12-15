-- migration v8: monthly age update
\i supabase/tests/assert.sql

-- helpers
SELECT pg_temp.eq(public._age_to_months('17.10'), 214, 'parse 17.10');
SELECT pg_temp.eq(public._age_to_months('18'), 216, 'parse 18');
SELECT pg_temp.eq(public._age_to_months('17.1'), 205, 'parse 17.1 = one month (not ten)');
SELECT pg_temp.eq(public._age_to_months('17.12'), NULL::int, 'reject 17.12');
SELECT pg_temp.eq(public._age_to_months('abc'), NULL::int, 'reject text');
SELECT pg_temp.eq(public._age_to_months(''), NULL::int, 'reject empty');
SELECT pg_temp.eq(public._months_to_age(215), '17.11', 'format 17.11');
SELECT pg_temp.eq(public._months_to_age(216), '18', 'format 18 (no .0)');
SELECT pg_temp.eq(public._parse_birth_date('16/01/2008'), DATE '2008-01-16', 'birth date DD/MM/YYYY');
SELECT pg_temp.eq(public._parse_birth_date('2008-01-16'), DATE '2008-01-16', 'birth date YYYY-MM-DD');
SELECT pg_temp.eq(public._parse_birth_date('31/02/2008'), NULL::date, 'impossible date rejected, no crash');
SELECT pg_temp.eq(public._parse_birth_date(''), NULL::date, 'empty birth date');
SELECT pg_temp.eq(public._age_months_on(DATE '2008-01-16', DATE '2026-12-15'), 18*12+10, 'age on 15.12.2026 = 18.10');
SELECT pg_temp.eq(public._age_months_on(DATE '2008-01-16', DATE '2027-01-16'), 19*12, 'birthday → 19');
SELECT pg_temp.eq(public._age_months_on(DATE '2008-02-29', DATE '2027-01-01'), 18*12+10, 'leap-day birth date');

-- data: like production (ages 3-4 months behind)
INSERT INTO students (id, last_name, passport_or_id, gregorian_date, age) VALUES
 ('90000000-0000-0000-0000-000000000001','a','p1','16/01/2008','18.7'),   -- 3 behind → 18.10
 ('90000000-0000-0000-0000-000000000002','b','p2','01/10/2008','17.11'),  -- 2 behind → 18.2
 ('90000000-0000-0000-0000-000000000003','c','p3','08/02/2009','16.9'),   -- 13 months → review
 ('90000000-0000-0000-0000-000000000004','d','p4','','17.11'),            -- no birth date → +1 → 18
 ('90000000-0000-0000-0000-000000000005','e','p5','',''),                 -- nothing → skipped
 ('90000000-0000-0000-0000-000000000006','f','p6','16/01/2008','19.2'),   -- age ahead of birth date → review
 ('90000000-0000-0000-0000-000000000007','g','p7','16/01/2008',''),       -- birth date only → filled
 ('90000000-0000-0000-0000-000000000008','h','p8','31/02/2008','16.3');   -- bad birth date → +1

CREATE TEMP TABLE run1 AS SELECT * FROM public.process_monthly_age_update(DATE '2026-12-15');
SELECT pg_temp.eq((SELECT count(*) FROM run1)::int, 8, 'every student processed once');
SELECT pg_temp.eq((SELECT age FROM students WHERE passport_or_id='p1'), '18.10', 'catch-up from birth date');
SELECT pg_temp.eq((SELECT age FROM students WHERE passport_or_id='p2'), '18.2', 'catch-up crosses year');
SELECT pg_temp.eq((SELECT age FROM students WHERE passport_or_id='p3'), '16.9', 'big gap NOT changed');
SELECT pg_temp.eq((SELECT status FROM monthly_age_updates WHERE student_id='90000000-0000-0000-0000-000000000003'), 'needs_review', 'big gap logged for review');
SELECT pg_temp.eq((SELECT age FROM students WHERE passport_or_id='p4'), '18', 'no birth date: +1 month, 17.11 → 18');
SELECT pg_temp.eq((SELECT age FROM students WHERE passport_or_id='p5'), '', 'nothing to go on: untouched');
SELECT pg_temp.eq((SELECT status FROM monthly_age_updates WHERE student_id='90000000-0000-0000-0000-000000000005'), 'skipped', 'skipped is logged');
SELECT pg_temp.eq((SELECT age FROM students WHERE passport_or_id='p6'), '19.2', 'never moves an age backwards');
SELECT pg_temp.eq((SELECT age FROM students WHERE passport_or_id='p7'), '18.10', 'empty age filled from birth date');
SELECT pg_temp.eq((SELECT age FROM students WHERE passport_or_id='p8'), '16.4', 'invalid birth date: +1 month');
SELECT pg_temp.eq((SELECT old_age||'→'||new_age FROM monthly_age_updates WHERE student_id='90000000-0000-0000-0000-000000000001'), '18.7→18.10', 'log keeps old and new age');
SELECT pg_temp.eq((SELECT update_date FROM monthly_age_updates LIMIT 1), DATE '2026-12-01', 'logged under the month');

-- same month again: nothing changes
CREATE TEMP TABLE run2 AS SELECT * FROM public.process_monthly_age_update(DATE '2026-12-31');
SELECT pg_temp.eq((SELECT count(*) FROM run2)::int, 0, 'second run in same month does nothing');
SELECT pg_temp.eq((SELECT age FROM students WHERE passport_or_id='p4'), '18', 'no double +1 in same month');

-- next month (cron on 1.1.2027)
CREATE TEMP TABLE run3 AS SELECT * FROM public.process_monthly_age_update(DATE '2027-01-01');
SELECT pg_temp.eq((SELECT age FROM students WHERE passport_or_id='p1'), '18.11', 'January: birth date → 18.11');
SELECT pg_temp.eq((SELECT age FROM students WHERE passport_or_id='p4'), '18.1', 'January: +1 → 18.1');
SELECT pg_temp.eq((SELECT age FROM students WHERE passport_or_id='p3'), '16.9', 'still waiting for review');
SELECT pg_temp.eq((SELECT count(*) FROM monthly_age_updates)::int, 16, 'two months logged');

-- tuition / start date untouched by the age job
SELECT pg_temp.eq((SELECT count(*) FROM tuition_transactions WHERE student_id::text LIKE '90000000%')::int, 0, 'no tuition side-effects');

-- the cron command as stored in production works
SELECT pg_temp.check((SELECT count(*) >= 0 FROM (SELECT public.process_monthly_age_update()) x), 'cron command "SELECT public.process_monthly_age_update();" runs');

-- permissions: the app cannot run it or write the log
SELECT pg_temp.check(NOT has_function_privilege('authenticated', 'public.process_monthly_age_update(date)', 'EXECUTE'), 'authenticated cannot run it');
SELECT pg_temp.check(NOT has_function_privilege('anon', 'public.process_monthly_age_update(date)', 'EXECUTE'), 'anon cannot run it');
SELECT pg_temp.check(NOT has_table_privilege('authenticated', 'public.monthly_age_updates', 'INSERT'), 'app cannot write the log');
SELECT pg_temp.check(NOT has_table_privilege('anon', 'public.monthly_age_updates', 'SELECT'), 'anon cannot read the log');
