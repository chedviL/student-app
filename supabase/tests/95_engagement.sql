-- migration v9: engagement and wedding date
\i supabase/tests/assert.sql

INSERT INTO auth.users (id, email) VALUES ('95000000-0000-0000-0000-0000000000aa', 'secretary@example.test');
INSERT INTO students (id, first_name, last_name, passport_or_id, tuition, tuition_rank, tuition_currency, tuition_start_date) VALUES
 ('95000000-0000-0000-0000-000000000001', 'א', 'מאורס', '950000001', '1000', 'אשראי', 'ILS', '2026-08-20'),
 ('95000000-0000-0000-0000-000000000002', 'ב', 'רגיל',  '950000002', '1000', 'אשראי', 'ILS', '2026-08-20');

SELECT pg_temp.eq((SELECT count(*) FROM students WHERE is_engaged)::int, 0, 'nobody is engaged by default');
SELECT pg_temp.eq((SELECT count(*) FROM students WHERE wedding_date IS NOT NULL)::int, 0, 'no wedding date by default');
SELECT pg_temp.raises($$INSERT INTO students (id, last_name, passport_or_id, is_engaged) VALUES (gen_random_uuid(), 'x', 'x1', NULL)$$,
       'is_engaged cannot be NULL');
SELECT pg_temp.raises($$UPDATE students SET wedding_date = 'not a date' WHERE passport_or_id = '950000001'$$,
       'wedding_date must be a real date');

-- the app (authenticated) can set and clear the fields
SELECT set_config('request.jwt.claim.role', 'authenticated', false),
       set_config('request.jwt.claim.sub', '95000000-0000-0000-0000-0000000000aa', false);
SET ROLE authenticated;
UPDATE students SET is_engaged = true, wedding_date = '2027-02-18' WHERE id = '95000000-0000-0000-0000-000000000001';
RESET ROLE;
SELECT pg_temp.eq((SELECT is_engaged::text || '|' || wedding_date::text FROM students WHERE id = '95000000-0000-0000-0000-000000000001'),
       'true|2027-02-18', 'app saves engagement + wedding date');
SELECT pg_temp.eq((SELECT tuition_start_date FROM students WHERE id = '95000000-0000-0000-0000-000000000001'), DATE '2026-08-20',
       'start date untouched');
SELECT pg_temp.eq((SELECT count(*) FROM student_tuition_audit WHERE student_id = '95000000-0000-0000-0000-000000000001' AND operation = 'UPDATE')::int, 0,
       'no tuition audit entry (not a tuition change)');

-- monthly tuition is not affected by engagement
SELECT pg_temp.eq((SELECT count(*) FROM process_monthly_tuition(date_trunc('month', current_date)::date) x)::int >= 0, true, 'tuition run works');
SELECT pg_temp.eq((SELECT count(*) FROM tuition_transactions WHERE student_id = '95000000-0000-0000-0000-000000000001' AND transaction_type = 'monthly_charge')::int,
                  (SELECT count(*) FROM tuition_transactions WHERE student_id = '95000000-0000-0000-0000-000000000002' AND transaction_type = 'monthly_charge')::int,
       'engaged student is charged exactly like a regular one');
SELECT pg_temp.check((SELECT count(*) FROM tuition_transactions WHERE student_id = '95000000-0000-0000-0000-000000000001' AND transaction_type = 'monthly_charge') > 0,
       'engaged student was charged (comparison is not vacuous)');

-- graduating keeps the data
SET ROLE authenticated;
SELECT pg_temp.check((graduate_student('95000000-0000-0000-0000-000000000001', '2026-12-20')).id IS NOT NULL, 'graduate engaged student');
RESET ROLE;
SELECT pg_temp.eq((SELECT is_engaged::text || '|' || wedding_date::text FROM alumni WHERE id = '95000000-0000-0000-0000-000000000001'),
       'true|2027-02-18', 'engagement + wedding date copied to alumni');
SELECT pg_temp.eq((SELECT tuition_currency FROM alumni WHERE id = '95000000-0000-0000-0000-000000000001'), 'ILS', 'currency still copied (v7 behaviour kept)');
SET ROLE authenticated;
SELECT pg_temp.check((graduate_student('95000000-0000-0000-0000-000000000002', '2026-12-20')).id IS NOT NULL, 'graduate regular student');
RESET ROLE;
SELECT pg_temp.eq((SELECT is_engaged::text || '|' || coalesce(wedding_date::text, '-') FROM alumni WHERE id = '95000000-0000-0000-0000-000000000002'),
       'false|-', 'regular student copied as not engaged');

-- move function still closed to the app
SELECT pg_temp.check(NOT has_function_privilege('authenticated', 'public._move_student_to_alumni(uuid,date,text)', 'EXECUTE'), 'move function closed to app');
SELECT pg_temp.check(NOT has_function_privilege('anon', 'public._move_student_to_alumni(uuid,date,text)', 'EXECUTE'), 'move function closed to anon');

-- rollback, then graduation still works (v7 behaviour); re-applying v9 works again
INSERT INTO students (id, last_name, passport_or_id, is_engaged, wedding_date) VALUES
 ('95000000-0000-0000-0000-000000000003', 'אחרי-ביטול', '950000003', true, '2027-03-01'),
 ('95000000-0000-0000-0000-000000000004', 'אחרי-התקנה', '950000004', true, '2027-04-01');
\i supabase/migration_v9_rollback.sql
SET ROLE authenticated;
SELECT pg_temp.check((graduate_student('95000000-0000-0000-0000-000000000003', '2026-12-20')).id IS NOT NULL, 'after rollback: graduation still works');
RESET ROLE;
SELECT pg_temp.eq((SELECT is_engaged::text FROM alumni WHERE id = '95000000-0000-0000-0000-000000000003'), 'false', 'after rollback: data not copied (expected, v7 function)');
SELECT pg_temp.check(NOT has_function_privilege('authenticated', 'public._move_student_to_alumni(uuid,date,text)', 'EXECUTE'), 'after rollback: move function still closed');
\i supabase/migration_v9_engagement.sql
SET ROLE authenticated;
SELECT pg_temp.check((graduate_student('95000000-0000-0000-0000-000000000004', '2026-12-20')).id IS NOT NULL, 're-applied v9: graduation works');
RESET ROLE;
SELECT pg_temp.eq((SELECT is_engaged::text || '|' || wedding_date::text FROM alumni WHERE id = '95000000-0000-0000-0000-000000000004'), 'true|2027-04-01', 're-applied v9: data copied again');
SELECT pg_temp.eq((SELECT count(*) FROM graduation_log WHERE student_id::text LIKE '95000000%' AND status = 'moved')::int, 4, 'every move logged');
