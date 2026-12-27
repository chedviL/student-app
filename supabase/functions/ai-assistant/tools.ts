/**
 * The questions the assistant can put to the database. Read only.
 * Every query runs with the login of the person asking, so Row Level Security applies.
 * Whatever a tool returns is sent to the AI provider. Free-text payment notes are left
 * out on purpose: people type payment card numbers into them.
 */
type Row = Record<string, unknown>;
type Result = PromiseLike<{ data: unknown; error: { message: string } | null }>;
// the small part of the Supabase client used here
interface Query extends Result {
  eq(column: string, value: unknown): Query;
  is(column: string, value: null): Query;
  order(column: string, options?: { ascending: boolean }): Query;
  range(from: number, to: number): Query;
}
export interface Db {
  from(table: string): { select(columns: string): Query };
}

const PAGE = 1000;
const MAX_LISTED = 100;
const SHARED_COLUMNS =
  "id, first_name, last_name, passport_or_id, class_name, community, city, street, age, gregorian_date, hebrew_date, father_name, mother_name, home_phone, father_phone, mother_phone, email, tuition, tuition_rank, tuition_start_date, is_engaged, wedding_date";

const text = (v: unknown) => String(v ?? "").trim();
const orNull = (v: unknown) => text(v) || null;
const words = (v: unknown) =>
  text(v).normalize("NFKD").replace(/[\u0591-\u05C7]/g, "").replace(/["'״׳]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim().toLowerCase().split(" ").filter(Boolean);
const nameOf = (r: Row) => `${text(r.last_name)} ${text(r.first_name)}`.trim();

/** Age in months, from the birth date (DD/MM/YYYY) or, without one, from the stored age ("18.10" = 18 years, 10 months). */
export function ageInMonths(row: Row, now = new Date()): number | null {
  const born = text(row.gregorian_date).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (born) {
    const [day, month, year] = born.slice(1).map(Number);
    return (now.getFullYear() - year) * 12 + now.getMonth() + 1 - month - (now.getDate() < day ? 1 : 0);
  }
  const stored = text(row.age).match(/^(\d{1,2})(?:\.(\d{1,2}))?$/);
  return stored ? Number(stored[1]) * 12 + Number(stored[2] ?? 0) : null;
}
const ageText = (row: Row) => {
  const months = ageInMonths(row);
  return months === null ? null : `${Math.floor(months / 12)} שנים ו-${months % 12} חודשים`;
};

async function readAll(db: Db, table: string, columns: string, orderBy: string): Promise<Row[]> {
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db.from(table).select(columns).order(orderBy).range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    const page = (data ?? []) as Row[];
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

interface Person { row: Row; alumnus: boolean; name: string; balance: number; currency: string | null }

/** Active students or alumni, with their balance. */
async function people(db: Db, alumnus = false): Promise<Person[]> {
  const [students, balances] = await Promise.all([
    alumnus
      ? readAll(db, "alumni", `${SHARED_COLUMNS}, alumni_phone, graduated_at`, "id")
      : readAll(db, "students", `${SHARED_COLUMNS}, planned_graduation_date`, "id"),
    readAll(db, "tuition_balances", "student_id, currency, current_balance", "student_id"),
  ]);
  const byId = new Map(balances.map((b) => [text(b.student_id), b]));
  return students
    .map((row) => {
      const b = byId.get(text(row.id));
      return { row, alumnus, name: nameOf(row), balance: Number(b?.current_balance ?? 0), currency: orNull(b?.currency) };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "he"));
}

const everyone = async (db: Db) => (await Promise.all([people(db), people(db, true)])).flat();

const brief = (p: Person) => ({
  student_id: text(p.row.id),
  status: p.alumnus ? "בוגר" : "תלמיד פעיל",
  name: p.name,
  first_name: orNull(p.row.first_name),
  last_name: orNull(p.row.last_name),
  id_number: orNull(p.row.passport_or_id),
  class_name: orNull(p.row.class_name),
  city: orNull(p.row.city),
});
const money = (p: Person) => ({
  currency: p.currency,
  debt: p.balance < 0 ? -p.balance : 0,
  credit: p.balance > 0 ? p.balance : 0,
});
const stringList = (v: unknown) => (Array.isArray(v) ? v.map(text).filter(Boolean) : []);

type Args = Record<string, unknown>;
const handlers: Record<string, (db: Db, args: Args) => Promise<unknown>> = {
  async search_students(db, args) {
    const wanted = words(args.name);
    if (!wanted.length) return { count: 0, students: [] };
    const all = await everyone(db);
    const asId = (v: unknown) => text(v).replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();
    const byId = all.filter((p) => asId(p.row.passport_or_id) && asId(p.row.passport_or_id) === asId(args.name));
    if (byId.length) return { count: byId.length, truncated: false, students: byId.map(brief) };
    const matching = (hit: (have: string, want: string) => boolean) =>
      all.filter((p) => { const have = words(p.name); return wanted.every((w) => have.some((h) => hit(h, w))); });
    const exact = matching((h, w) => h === w);
    const found = exact.length ? exact : matching((h, w) => h.startsWith(w));
    return { count: found.length, truncated: found.length > 15, students: found.slice(0, 15).map(brief) };
  },

  async get_student(db, args) {
    const p = (await everyone(db)).find((x) => text(x.row.id) === text(args.student_id));
    if (!p) return { found: false };
    const r = p.row;
    return {
      found: true,
      ...brief(p),
      community: orNull(r.community),
      street: orNull(r.street),
      email: orNull(r.email),
      home_phone: orNull(r.home_phone),
      father_phone: orNull(r.father_phone),
      mother_phone: orNull(r.mother_phone),
      ...(p.alumnus ? { own_phone: orNull(r.alumni_phone), left_on: orNull(text(r.graduated_at).slice(0, 10)) } : {}),
      age: ageText(r),
      birth_date: orNull(r.gregorian_date),
      hebrew_birth_date: orNull(r.hebrew_date),
      father_name: orNull(r.father_name),
      mother_name: orNull(r.mother_name),
      monthly_price: orNull(r.tuition),
      payment_method: orNull(r.tuition_rank),
      billing_start_date: orNull(r.tuition_start_date),
      is_engaged: r.is_engaged === true,
      wedding_date: orNull(r.wedding_date),
      planned_leaving_date: orNull(r.planned_graduation_date),
      ...money(p),
    };
  },

  async get_student_payments(db, args) {
    const { data, error } = await db.from("tuition_transactions")
      .select("transaction_date, billing_month, amount, currency, transaction_type")
      .eq("student_id", text(args.student_id)).is("cancelled_at", null)
      .order("transaction_date", { ascending: false }).range(0, PAGE - 1);
    if (error) throw new Error(error.message);
    const kinds: Record<string, string> = {
      monthly_charge: "חיוב חודשי", manual_charge: "חיוב ידני", automatic_payment: "תשלום אוטומטי",
      manual_payment: "תשלום ידני", adjustment: "תיקון",
    };
    const rows = (data ?? []) as Row[];
    const totals = [...new Set(rows.map((t) => text(t.currency)))].map((currency) => {
      const own = rows.filter((t) => text(t.currency) === currency);
      const sum = (list: Row[]) => list.reduce((s, t) => s + Math.abs(Number(t.amount)), 0);
      const charges = own.filter((t) => Number(t.amount) < 0);
      const payments = own.filter((t) => Number(t.amount) > 0);
      return {
        currency, charged: sum(charges), charges: charges.length, paid: sum(payments), payments: payments.length,
        first_month: own.map((t) => text(t.billing_month).slice(0, 7)).sort()[0],
      };
    });
    return {
      note: "totals: כל התנועות. transactions: 24 האחרונות. סכום שלילי הוא חיוב, חיובי הוא תשלום.",
      totals,
      transactions: rows.slice(0, 24).map((t) => ({
        date: t.transaction_date, month: text(t.billing_month).slice(0, 7),
        kind: kinds[text(t.transaction_type)] ?? text(t.transaction_type),
        amount: Number(t.amount), currency: t.currency,
      })),
    };
  },

  async list_values(db, args) {
    const field = ["class_name", "community", "city", "tuition_rank"].find((f) => f === args.field);
    if (!field) throw new Error("unknown field");
    const counts = new Map<string, number>();
    for (const r of await readAll(db, "students", `id, ${field}`, "id")) {
      const v = text(r[field]) || "(לא רשום)";
      counts.set(v, (counts.get(v) ?? 0) + 1);
    }
    return { values: [...counts].map(([value, students]) => ({ value, students })).sort((a, b) => b.students - a.students) };
  },

  async list_students(db, args) {
    const isOneOf = (list: unknown, v: unknown) => { const l = stringList(list); return !l.length || l.includes(text(v)); };
    let found = (await people(db, args.group === "alumni")).filter((p) =>
      isOneOf(args.classes, p.row.class_name) && isOneOf(args.communities, p.row.community) &&
      isOneOf(args.cities, p.row.city) && isOneOf(args.payment_methods, p.row.tuition_rank) &&
      (args.only_in_debt !== true || p.balance < 0) &&
      (args.only_engaged !== true || p.row.is_engaged === true));
    if (args.sort_by === "oldest_first" || args.sort_by === "youngest_first") {
      const sign = args.sort_by === "oldest_first" ? -1 : 1;
      const known = found.filter((p) => ageInMonths(p.row) !== null);
      // by day of birth, not only by month
      const born = (p: Person) => {
        const d = text(p.row.gregorian_date).split("/").map(Number);
        return d.length === 3 ? new Date(d[2], d[1] - 1, d[0]).getTime() : 0;
      };
      known.sort((a, b) => sign * (ageInMonths(a.row)! - ageInMonths(b.row)!) || -sign * (born(a) - born(b)));
      found = [...known, ...found.filter((p) => ageInMonths(p.row) === null)];
    } else if (args.only_in_debt === true) {
      // dollars and shekels are not comparable, so each currency is sorted on its own
      found = [...found].sort((a, b) => text(a.currency).localeCompare(text(b.currency)) || a.balance - b.balance);
    }
    return {
      count: found.length,
      truncated: found.length > MAX_LISTED,
      students: found.slice(0, MAX_LISTED).map((p) => ({
        ...brief(p),
        ...(args.sort_by === "name" ? {} : { age: ageText(p.row), birth_date: orNull(p.row.gregorian_date) }),
        ...(args.only_in_debt === true ? money(p) : {}),
        ...(args.only_engaged === true ? { wedding_date: orNull(p.row.wedding_date) } : {}),
      })),
    };
  },

  async get_summary(db) {
    const [all, alumni] = await Promise.all([people(db), people(db, true)]);
    const inDebt = (c: string, group = all) => group.filter((p) => p.currency === c && p.balance < 0);
    const total = (list: Person[]) => list.reduce((sum, p) => sum - p.balance, 0);
    return {
      active_students: all.length,
      engaged: all.filter((p) => p.row.is_engaged === true).length,
      in_debt_shekels: { students: inDebt("ILS").length, total: total(inDebt("ILS")) },
      in_debt_dollars: { students: inDebt("USD").length, total: total(inDebt("USD")) },
      alumni: alumni.length,
      alumni_in_debt_shekels: { alumni: inDebt("ILS", alumni).length, total: total(inDebt("ILS", alumni)) },
      alumni_in_debt_dollars: { alumni: inDebt("USD", alumni).length, total: total(inDebt("USD", alumni)) },
    };
  },
};

export async function runTool(db: Db, name: string, args: Args): Promise<unknown> {
  const handler = Object.hasOwn(handlers, name) ? handlers[name] : undefined;
  if (!handler) throw new Error(`Unknown tool: ${name}`);
  return await handler(db, args);
}

const tool = (name: string, description: string, properties: Record<string, unknown> = {}) => ({
  type: "function",
  function: {
    name, description, strict: true,
    parameters: { type: "object", properties, required: Object.keys(properties), additionalProperties: false },
  },
});
const list = (description: string) => ({ type: "array", items: { type: "string" }, description });
const studentId = { type: "string", description: "student_id כפי שחזר מכלי אחר" };

export const tools = [
  tool("search_students", "חיפוש תלמיד פעיל או בוגר לפי שם, חלק משם או תעודת זהות / דרכון. להשתמש קודם כשניתן שם או מספר.",
    { name: { type: "string", description: "השם או מספר הזהות בלבד, בלי מילים נוספות" } }),
  tool("get_student", "כל הפרטים של תלמיד או בוגר: ת\"ז, טלפונים של הבית והאב והאם, כתובת, מייל, שיעור, קהילה, גיל ותאריך לידה, שמות הורים, מחיר חודשי, אמצעי תשלום, אירוסין ויתרת חוב.",
    { student_id: studentId }),
  tool("get_student_payments", "חיובים ותשלומים של תלמיד: סך הכול חויב ושולם, ו-24 התנועות האחרונות. להשתמש גם כששואלים למה החוב גבוה.", { student_id: studentId }),
  tool("list_values", "הערכים הרשומים בשדה מסוים אצל תלמידים פעילים, ומספר התלמידים בכל ערך.",
    { field: { type: "string", enum: ["class_name", "community", "city", "tuition_rank"] } }),
  tool("list_students", "רשימת תלמידים פעילים או בוגרים ומספרם לפי סינון, עם ת\"ז. רשימה ריקה = בלי סינון בשדה הזה.", {
    group: { type: "string", enum: ["active", "alumni"], description: "active אלא אם שאלו על בוגרים" },
    classes: list("שיעורים, בדיוק כפי שחזרו מ-list_values"),
    communities: list("קהילות, בדיוק כפי שחזרו מ-list_values"),
    cities: list("ערים, בדיוק כפי שחזרו מ-list_values"),
    payment_methods: list("אמצעי תשלום (tuition_rank), בדיוק כפי שחזרו מ-list_values"),
    only_in_debt: { type: "boolean", description: "רק תלמידים בחוב, מהחוב הגבוה לנמוך" },
    only_engaged: { type: "boolean", description: "רק מאורסים" },
    sort_by: { type: "string", enum: ["name", "oldest_first", "youngest_first"], description: "oldest_first לשאלה מי הכי מבוגר, youngest_first לשאלה מי הכי צעיר. אחרת name" },
  }),
  tool("get_summary", "מספרים כוללים, לתלמידים פעילים ולבוגרים בנפרד: כמה הם, כמה מאורסים, מספר בעלי החוב וסך החוב בשקלים ובדולרים."),
];
