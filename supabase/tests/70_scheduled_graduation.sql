-- migration v7: scheduled graduation, atomic move, currency kept, permissions
\i supabase/tests/assert.sql

INSERT INTO auth.users (id, email) VALUES ('70000000-0000-0000-0000-0000000000aa', 'secretary@example.test');
INSERT INTO students (id, first_name, last_name, passport_or_id, class_name, tuition, tuition_rank, tuition_currency, tuition_start_date, email, father_phone, planned_graduation_date) VALUES
 ('70000000-0000-0000-0000-000000000001', 'א', 'עוזב-היום',  '700000001', 'כיתה ג', '700',  'אשראי', 'USD', '2026-08-20', 'a@x.test', '050-1', '2027-01-15'),
 ('70000000-0000-0000-0000-000000000002', 'ב', 'עוזב-אתמול', '700000002', 'כיתה ג', '1400', 'מזומן', 'ILS', '2026-08-20', NULL,       NULL,    '2027-01-14'),
 ('70000000-0000-0000-0000-000000000003', 'ג', 'עוזב-מחר',   '700000003', 'כיתה ג', '1000', 'בנקאי', 'ILS', '2026-08-20', NULL,       NULL,    '2027-01-16'),
 ('70000000-0000-0000-0000-000000000004', 'ד', 'נשאר',       '700000004', 'כיתה ג', '1000', 'אשראי', 'ILS', '2026-08-20', NULL,       NULL,    NULL),
 ('70000000-0000-0000-0000-000000000005', 'ה', 'כפול-תז',    '700000099', 'כיתה ג', '1000', 'אשראי', 'ILS', '2026-08-20', NULL,       NULL,    '2027-01-10'),
 ('70000000-0000-0000-0000-000000000006', 'ו', 'עוזב-עכשיו', '700000006', 'כיתה ד', '500',  'א"א',   'USD', '2026-09-20', NULL,       NULL,    NULL);
-- an alumnus that already has the ID of student 5 → his move must fail alone
INSERT INTO alumni (id, last_name, passport_or_id) VALUES ('70000000-0000-0000-0000-0000000000f9', 'בוגר-קיים', '700000099');
INSERT INTO tuition_transactions (student_id, billing_month, transaction_date, amount, currency, transaction_type, source)
VALUES ('70000000-0000-0000-0000-000000000001', '2026-12-01', '2026-12-20', -700, 'USD', 'monthly_charge', 'automatic');

-- ── the daily job, for 15.01.2027 ──────────────────────────────────────────────
CREATE TEMP TABLE run1 AS SELECT * FROM process_scheduled_graduations('2027-01-15');
SELECT pg_temp.eq((SELECT count(*) FROM run1 WHERE status = 'moved')::int, 2, 'moves today''s and yesterday''s leavers');
SELECT pg_temp.eq((SELECT count(*) FROM run1 WHERE status = 'failed')::int, 1, 'duplicate ID fails');
SELECT pg_temp.check((SELECT error FROM run1 WHERE status = 'failed') ILIKE '%duplicate%', 'failure reason recorded');
SELECT pg_temp.check(EXISTS (SELECT 1 FROM students WHERE id = '70000000-0000-0000-0000-000000000005'
                             AND planned_graduation_date = '2027-01-10'), 'failed student stays in the list with his date');
SELECT pg_temp.check(EXISTS (SELECT 1 FROM students WHERE id = '70000000-0000-0000-0000-000000000003'), 'tomorrow''s leaver stays');
SELECT pg_temp.check(EXISTS (SELECT 1 FROM students WHERE id = '70000000-0000-0000-0000-000000000004'), 'student without a date stays');
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM students WHERE id IN ('70000000-0000-0000-0000-000000000001','70000000-0000-0000-0000-000000000002')),
       'moved students left the list');

-- what was copied
SELECT pg_temp.eq((SELECT tuition_currency FROM alumni WHERE id = '70000000-0000-0000-0000-000000000001'), 'USD', 'currency is kept (was lost before)');
SELECT pg_temp.eq((SELECT graduated_at FROM alumni WHERE id = '70000000-0000-0000-0000-000000000001'), timestamptz '2027-01-15 00:00:00+00', 'graduated_at = planned date, same storage as before');
SELECT pg_temp.eq((SELECT graduated_at FROM alumni WHERE id = '70000000-0000-0000-0000-000000000002'), timestamptz '2027-01-14 00:00:00+00', 'late run uses the planned date, not the run date');
SELECT pg_temp.eq((SELECT tuition_start_date FROM alumni WHERE id = '70000000-0000-0000-0000-000000000001'), '2026-08-20', 'start date copied (text in alumni)');
SELECT pg_temp.eq((SELECT email || '|' || father_phone || '|' || tuition || '|' || tuition_rank || '|' || class_name || '|' || passport_or_id
                   FROM alumni WHERE id = '70000000-0000-0000-0000-000000000001'),
                  'a@x.test|050-1|700|אשראי|כיתה ג|700000001', 'other fields copied');
SELECT pg_temp.eq((SELECT current_balance FROM tuition_balances WHERE student_id = '70000000-0000-0000-0000-000000000001'), -700::numeric,
       'balance still visible after the move');
SELECT pg_temp.eq((SELECT count(*) FROM tuition_transactions WHERE student_id = '70000000-0000-0000-0000-000000000001')::int, 1,
       'transactions untouched');

-- log
SELECT pg_temp.eq((SELECT count(*) FROM graduation_log WHERE source = 'scheduled' AND status = 'moved')::int, 2, 'log: 2 moved');
SELECT pg_temp.eq((SELECT count(*) FROM graduation_log WHERE status = 'failed')::int, 1, 'log: 1 failed');

-- running again the same day changes nothing new, the failed one is retried and logged again
CREATE TEMP TABLE run2 AS SELECT * FROM process_scheduled_graduations('2027-01-15');
SELECT pg_temp.eq((SELECT count(*) FROM run2 WHERE status = 'moved')::int, 0, 'second run moves nobody new (idempotent)');
SELECT pg_temp.eq((SELECT count(*) FROM run2 WHERE status = 'failed')::int, 1, 'second run retries the failed one');
SELECT pg_temp.eq((SELECT count(*) FROM alumni WHERE id::text LIKE '70000000%')::int, 3, 'no duplicate alumni rows');

-- next day: tomorrow's leaver moves
CREATE TEMP TABLE run3 AS SELECT * FROM process_scheduled_graduations('2027-01-16');
SELECT pg_temp.check(EXISTS (SELECT 1 FROM run3 WHERE student_id = '70000000-0000-0000-0000-000000000003' AND status = 'moved'), 'moves on his day');

-- ── the app ─────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION pg_temp.as_app_user() RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claim.role', 'authenticated', false),
         set_config('request.jwt.claim.sub', '70000000-0000-0000-0000-0000000000aa', false);
$$;
SELECT pg_temp.as_app_user();
SET ROLE authenticated;

-- schedule, change, cancel: ordinary updates
UPDATE students SET planned_graduation_date = '2027-02-01' WHERE id = '70000000-0000-0000-0000-000000000004';
UPDATE students SET planned_graduation_date = '2027-03-01' WHERE id = '70000000-0000-0000-0000-000000000004';
SELECT pg_temp.eq((SELECT planned_graduation_date FROM students WHERE id = '70000000-0000-0000-0000-000000000004'), date '2027-03-01', 'app can set and change the date');
UPDATE students SET planned_graduation_date = NULL WHERE id = '70000000-0000-0000-0000-000000000004';
SELECT pg_temp.check((SELECT planned_graduation_date FROM students WHERE id = '70000000-0000-0000-0000-000000000004') IS NULL, 'app can cancel');
SELECT pg_temp.eq((SELECT tuition_start_date FROM students WHERE id = '70000000-0000-0000-0000-000000000004'), date '2026-08-20', 'start date untouched');

-- leave now
SELECT pg_temp.eq((SELECT tuition_currency FROM graduate_student('70000000-0000-0000-0000-000000000006', '2027-01-20')), 'USD', 'leave now: moved with currency');
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM students WHERE id = '70000000-0000-0000-0000-000000000006'), 'leave now: left the list');
SELECT pg_temp.check(EXISTS (SELECT 1 FROM graduation_log WHERE student_id = '70000000-0000-0000-0000-000000000006'
                             AND source = 'manual' AND created_by = '70000000-0000-0000-0000-0000000000aa'), 'leave now: logged with the user');
SELECT pg_temp.raises($$SELECT graduate_student('70000000-0000-0000-0000-000000000006', '2027-01-20')$$, 'leave now twice: student not found');
SELECT pg_temp.raises($$SELECT graduate_student('70000000-0000-0000-0000-000000000005', '2027-01-20')$$, 'leave now with duplicate ID: rejected');
SELECT pg_temp.check(EXISTS (SELECT 1 FROM students WHERE id = '70000000-0000-0000-0000-000000000005'), 'rejected move leaves the student in place (atomic)');

-- what the app may not do
SELECT pg_temp.raises($$SELECT * FROM process_scheduled_graduations('2030-01-01')$$, 'app user cannot run the daily job');
SELECT pg_temp.raises($$SELECT _move_student_to_alumni('70000000-0000-0000-0000-000000000004', '2027-01-20', 'manual')$$, 'app user cannot call the internal move');
SELECT pg_temp.raises($$INSERT INTO graduation_log (student_id, graduated_on, source, status) VALUES (gen_random_uuid(), '2027-01-01', 'manual', 'moved')$$, 'app user cannot write the log');
SELECT pg_temp.check((SELECT count(*) FROM graduation_log) > 0, 'app user can read the log');
SELECT pg_temp.check((SELECT count(*) FROM overdue_scheduled_graduations()) >= 0, 'app user can read the overdue check');
RESET ROLE;

-- anon: nothing
SELECT set_config('request.jwt.claim.role', 'anon', false);
SET ROLE anon;
SELECT pg_temp.raises($$SELECT graduate_student('70000000-0000-0000-0000-000000000004', '2027-01-20')$$, 'anon cannot graduate');
SELECT pg_temp.raises($$SELECT count(*) FROM graduation_log$$, 'anon cannot read the log');
RESET ROLE;

-- overdue check sees the failed one (its planned date 10.01.2027 is in the past relative to "now" only after that date;
-- emulate by moving it to a clearly past date)
UPDATE students SET planned_graduation_date = '2020-01-01' WHERE id = '70000000-0000-0000-0000-000000000005';
SELECT pg_temp.eq((SELECT count(*) FROM overdue_scheduled_graduations() WHERE student_id = '70000000-0000-0000-0000-000000000005')::int, 1,
       'overdue check lists a student the job could not move');
SELECT pg_temp.check((SELECT last_error FROM overdue_scheduled_graduations() WHERE student_id = '70000000-0000-0000-0000-000000000005') ILIKE '%duplicate%',
       'overdue check shows why');

-- the monthly tuition run does not charge a student who already left
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM process_monthly_tuition(date_trunc('month', current_date)::date) x
                                 WHERE x::text LIKE '%70000000-0000-0000-0000-000000000001%'),
       'monthly run ignores a graduated student');
