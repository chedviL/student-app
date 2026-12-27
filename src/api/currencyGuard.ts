import { supabase } from "../lib/supabaseClient";

/**
 * The balance counts only transactions in the person's current currency. Switching
 * the currency while there are active transactions in the other one would make a
 * debt disappear from every screen, so it is refused.
 */
export async function assertCurrencyChangeSafe(personId: string, currency: string | null): Promise<void> {
  let q = supabase
    .from("tuition_transactions")
    .select("id")
    .eq("student_id", personId)
    .is("cancelled_at", null);
  if (currency) q = q.neq("currency", currency);
  const { data, error } = await q.limit(1);
  if (error) throw new Error(error.message);
  if ((data ?? []).length > 0) {
    throw new Error("אי אפשר לשנות מטבע: יש חיובים או תשלומים פעילים במטבע הקודם, והם ייעלמו מהיתרה. קודם מבטלים אותם, ואז משנים מטבע.");
  }
}
