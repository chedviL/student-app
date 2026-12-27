/**
 * The questions the assistant can put to the database. Read only.
 * Every query runs with the login of the person asking, so Row Level Security applies.
 * Phones, addresses, ID numbers and free-text notes are deliberately not read:
 * whatever a tool returns is sent to the AI provider.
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
const STUDENT_COLUMNS =
  "id, first_name, last_name, class_name, community, city, age, father_name, mother_name, tuition, tuition_rank, tuition_currency, tuition_start_date, is_engaged, wedding_date, planned_graduation_date";

const text = (v: unknown) => String(v ?? "").trim();
const orNull = (v: unknown) => text(v) || null;
const words = (v: unknown) =>
  text(v).normalize("NFKD").replace(/[\u0591-\u05C7]/g, "").replace(/["'״׳]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim().toLowerCase().split(" ").filter(Boolean);
const nameOf = (r: Row) => `${text(r.last_name)} ${text(r.first_name)}`.trim();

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

interface Person { row: Row; name: string; balance: number; currency: string | null }

/** Active students with their balance. The balance view also holds alumni; they are left out. */
async function people(db: Db): Promise<Person[]> {
  const [students, balances] = await Promise.all([
    readAll(db, "students", STUDENT_COLUMNS, "id"),
    readAll(db, "tuition_balances", "student_id, currency, current_balance", "student_id"),
  ]);
  const byId = new Map(balances.map((b) => [text(b.student_id), b]));
  return students
    .map((row) => {
      const b = byId.get(text(row.id));
      return { row, name: nameOf(row), balance: Number(b?.current_balance ?? 0), currency: orNull(b?.currency) };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "he"));
}

const brief = (p: Person) => ({
  student_id: text(p.row.id),
  name: p.name,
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
    const all = await people(db);
    const matching = (hit: (have: string, want: string) => boolean) =>
      all.filter((p) => { const have = words(p.name); return wanted.every((w) => have.some((h) => hit(h, w))); });
    const exact = matching((h, w) => h === w);
    const found = exact.length ? exact : matching((h, w) => h.startsWith(w));
    return { count: found.length, truncated: found.length > 15, students: found.slice(0, 15).map(brief) };
  },

  async get_student(db, args) {
    const p = (await people(db)).find((x) => text(x.row.id) === text(args.student_id));
    if (!p) return { found: false };
    const r = p.row;
    return {
      found: true,
      ...brief(p),
      community: orNull(r.community),
      age_years_and_months: orNull(r.age),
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
      .order("transaction_date", { ascending: false }).range(0, 23);
    if (error) throw new Error(error.message);
    const kinds: Record<string, string> = {
      monthly_charge: "חיוב חודשי", manual_charge: "חיוב ידני", automatic_payment: "תשלום אוטומטי",
      manual_payment: "תשלום ידני", adjustment: "תיקון",
    };
    return {
      note: "24 התנועות האחרונות. סכום שלילי הוא חיוב, חיובי הוא תשלום.",
      transactions: ((data ?? []) as Row[]).map((t) => ({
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
    let found = (await people(db)).filter((p) =>
      isOneOf(args.classes, p.row.class_name) && isOneOf(args.communities, p.row.community) &&
      isOneOf(args.cities, p.row.city) && isOneOf(args.payment_methods, p.row.tuition_rank) &&
      (args.only_in_debt !== true || p.balance < 0) &&
      (args.only_engaged !== true || p.row.is_engaged === true));
    // dollars and shekels are not comparable, so each currency is sorted on its own
    if (args.only_in_debt === true) {
      found = [...found].sort((a, b) => text(a.currency).localeCompare(text(b.currency)) || a.balance - b.balance);
    }
    return {
      count: found.length,
      truncated: found.length > MAX_LISTED,
      students: found.slice(0, MAX_LISTED).map((p) => ({
        ...brief(p),
        ...(args.only_in_debt === true ? money(p) : {}),
        ...(args.only_engaged === true ? { wedding_date: orNull(p.row.wedding_date) } : {}),
      })),
    };
  },

  async get_summary(db) {
    const all = await people(db);
    const inDebt = (c: string) => all.filter((p) => p.currency === c && p.balance < 0);
    const total = (list: Person[]) => list.reduce((sum, p) => sum - p.balance, 0);
    return {
      active_students: all.length,
      engaged: all.filter((p) => p.row.is_engaged === true).length,
      in_debt_shekels: { students: inDebt("ILS").length, total: total(inDebt("ILS")) },
      in_debt_dollars: { students: inDebt("USD").length, total: total(inDebt("USD")) },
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
  tool("search_students", "חיפוש תלמיד פעיל לפי שם או חלק משם, בכל סדר. להשתמש קודם כשניתן שם.",
    { name: { type: "string", description: "השם בלבד, בלי מילים נוספות" } }),
  tool("get_student", "פרטי תלמיד: שיעור, קהילה, עיר, גיל, שמות הורים, מחיר חודשי, אמצעי תשלום, אירוסין ויתרת חוב.",
    { student_id: studentId }),
  tool("get_student_payments", "24 החיובים והתשלומים האחרונים של תלמיד.", { student_id: studentId }),
  tool("list_values", "הערכים הרשומים בשדה מסוים ומספר התלמידים בכל ערך.",
    { field: { type: "string", enum: ["class_name", "community", "city", "tuition_rank"] } }),
  tool("list_students", "רשימת תלמידים פעילים ומספרם לפי סינון. רשימה ריקה = בלי סינון בשדה הזה.", {
    classes: list("שיעורים, בדיוק כפי שחזרו מ-list_values"),
    communities: list("קהילות, בדיוק כפי שחזרו מ-list_values"),
    cities: list("ערים, בדיוק כפי שחזרו מ-list_values"),
    payment_methods: list("אמצעי תשלום (tuition_rank), בדיוק כפי שחזרו מ-list_values"),
    only_in_debt: { type: "boolean", description: "רק תלמידים בחוב, מהחוב הגבוה לנמוך" },
    only_engaged: { type: "boolean", description: "רק מאורסים" },
  }),
  tool("get_summary", "מספרים כוללים: תלמידים פעילים, מאורסים, מספר בעלי החוב וסך החוב בשקלים ובדולרים."),
];
