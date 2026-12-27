/** Rules for the tuition fields, shared by every screen that edits them. */

/** Known payment methods. The first two and the funds are credited automatically by the monthly job. */
export const PAYMENT_METHODS = ['אשראי', 'בנקאי', 'א"א', 'מזומן', 'מרכז הצדקה', 'קירוב לבבות', 'שלילי', 'במעקב'];

/**
 * Cleans a price typed by hand ("1,400 " → "1400"). The monthly job skips any price
 * that is not a plain number, without a message, so anything else is refused here.
 */
export function normalizePrice(value: string): string {
  const v = String(value ?? '').trim().replace(/(\d),(?=\d{3}(\D|$))/g, '$1');
  if (v && !/^[0-9]+(\.[0-9]+)?$/.test(v)) {
    throw new Error(`שכר לימוד חייב להיות מספר בלבד (למשל 1400), בלי סימן מטבע או מילים. הוקלד: "${value}"`);
  }
  return v;
}

/** A price of 0 is deliberate: the student does not pay, and nothing about him needs attention. */
export function isFreeOfCharge(price: string | null | undefined): boolean {
  const v = String(price ?? '').trim();
  return v !== '' && Number(v) === 0;
}

/** Signed amount for a manual transaction. An adjustment keeps the sign that was typed. */
export function signedAmount(type: string, amount: number): number {
  if (type === 'manual_charge') return -Math.abs(amount);
  if (type === 'manual_payment') return Math.abs(amount);
  return amount;
}
