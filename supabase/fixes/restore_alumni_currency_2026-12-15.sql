-- Restore tuition_currency for graduates who lost it when they were moved to alumni.
--
-- Why: the old client-side move did not copy tuition_currency, so every student
-- moved since July 2026 shows "currency not set" and his remaining balance is
-- hidden on the alumni card (tuition_balances needs the currency).
-- Found on 15.12.2026: 19 alumni without currency. 18 have transactions in
-- exactly one currency, which is the evidence used here. 1 has no transactions
-- at all and is left as is (no evidence).
--
-- Touches only alumni.tuition_currency where it is NULL. Does not touch any
-- transaction. Keeps a backup table. Rolls back by itself unless exactly 18
-- rows are updated. Run once in the Supabase SQL Editor, after approval.

CREATE TABLE IF NOT EXISTS public.backup_alumni_currency_20261215 AS
SELECT a.id, a.tuition_currency, a.updated_at, now() AS backed_up_at
FROM public.alumni a
WHERE a.tuition_currency IS NULL;

DO $$
DECLARE n int;
BEGIN
  UPDATE public.alumni a
  SET tuition_currency = e.currency
  FROM (
    SELECT t.student_id, min(t.currency) AS currency
    FROM public.tuition_transactions t
    GROUP BY t.student_id
    HAVING count(DISTINCT t.currency) = 1
  ) e
  WHERE a.id = e.student_id AND a.tuition_currency IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 18 THEN
    RAISE EXCEPTION 'expected 18 graduates, would update % — nothing changed', n;
  END IF;
  RAISE NOTICE 'restored currency for % graduates', n;
END $$;

-- Check (read only): expect 1 row left without currency, 18 in the backup with a currency now
-- select count(*) from public.alumni where tuition_currency is null;                         -- 1
-- select a.tuition_currency, count(*) from public.alumni a
--   join public.backup_alumni_currency_20261215 b using (id) group by 1;                     -- ILS 12, USD 6, NULL 1
