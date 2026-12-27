import { supabase } from '../lib/supabaseClient';
import { expectedAgeMonth, expectedBillingMonths, type MissedJob } from '../utils/automaticJobs';

/**
 * Which automatic jobs left no result. A run that fails is rolled back together with its
 * log row, so the result itself is checked: charges / age rows of that month.
 * Throws when it cannot check, so "unknown" is never reported as "failed".
 */
export async function getMissedJobs(now: Date = new Date()): Promise<MissedJob[]> {
  const checks: (MissedJob & { rows: PromiseLike<{ data: unknown[] | null; error: { message: string } | null }> })[] = [
    ...expectedBillingMonths(now).map((month) => ({
      job: 'billing' as const, month,
      rows: supabase.from('tuition_transactions').select('id')
        .eq('billing_month', month).eq('transaction_type', 'monthly_charge').limit(1),
    })),
    {
      job: 'ages' as const, month: expectedAgeMonth(now),
      rows: supabase.from('monthly_age_updates').select('id').eq('update_date', expectedAgeMonth(now)).limit(1),
    },
  ];
  const results = await Promise.all(checks.map((c) => c.rows));
  const failed = results.find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  return checks.filter((_, i) => (results[i].data ?? []).length === 0).map(({ job, month }) => ({ job, month }));
}
