-- one-off fix: restore alumni currency from their own transactions (supabase/fixes/restore_alumni_currency_2026-12-15.sql)
\i supabase/tests/assert.sql
-- 12 ILS + 6 USD graduates without currency, 1 without transactions, 1 that already has a currency (untouched)
INSERT INTO alumni (id, last_name, passport_or_id, tuition_currency)
SELECT ('80000000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid, 'g' || g, 'p' || g, NULL FROM generate_series(1, 19) g;
INSERT INTO alumni (id, last_name, passport_or_id, tuition_currency) VALUES ('80000000-0000-0000-0000-000000000099', 'has', 'p99', 'USD');
INSERT INTO tuition_transactions (student_id, billing_month, transaction_date, amount, currency, transaction_type, source)
SELECT ('80000000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid, '2026-10-01', '2026-10-20', -100, CASE WHEN g <= 12 THEN 'ILS' ELSE 'USD' END, 'monthly_charge', 'automatic'
FROM generate_series(1, 18) g;
INSERT INTO tuition_transactions (student_id, billing_month, transaction_date, amount, currency, transaction_type, source)
VALUES ('80000000-0000-0000-0000-000000000099', '2026-10-01', '2026-10-20', -100, 'ILS', 'monthly_charge', 'automatic');

\i supabase/fixes/restore_alumni_currency_2026-12-15.sql
SELECT pg_temp.eq((SELECT count(*) FROM alumni WHERE tuition_currency IS NULL)::int, 1, 'one graduate without evidence stays empty');
SELECT pg_temp.eq((SELECT count(*) FROM alumni WHERE tuition_currency = 'ILS' AND id::text LIKE '80000000%')::int, 12, '12 restored to ILS');
SELECT pg_temp.eq((SELECT count(*) FROM alumni WHERE tuition_currency = 'USD' AND id::text LIKE '80000000%')::int, 7, '6 restored to USD + 1 untouched');
SELECT pg_temp.eq((SELECT tuition_currency FROM alumni WHERE id = '80000000-0000-0000-0000-000000000099'), 'USD', 'existing currency never overwritten');
SELECT pg_temp.eq((SELECT count(*) FROM backup_alumni_currency_20261215)::int, 19, 'backup holds the 19 rows as they were');
SELECT pg_temp.eq((SELECT current_balance FROM tuition_balances WHERE student_id = '80000000-0000-0000-0000-000000000013'), -100::numeric, 'balance visible again');
-- running it again: nothing to update → refuses and changes nothing
-- running it a second time updates 0 rows → the guard refuses
\set ON_ERROR_STOP 0
\i supabase/fixes/restore_alumni_currency_2026-12-15.sql
\set ON_ERROR_STOP 1
SELECT pg_temp.eq((SELECT count(*) FROM alumni WHERE tuition_currency IS NULL)::int, 1, 'second run changes nothing');
