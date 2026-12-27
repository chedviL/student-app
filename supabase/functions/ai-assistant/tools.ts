/**
 * The questions the assistant can put to the database. Read only.
 * Every read runs with the login of the person asking, so Row Level Security applies.
 *
 * Instead of one function per question, the data is turned into flat records and one
 * general tool ("query") filters, sorts, counts and sums them. The AI chooses the
 * query; the calculation itself is always done here.
 */
type Row = Record<string, unknown>;
type Value = string | number | boolean | null;
type Rec = Record<string, Value>;
type Result = PromiseLike<{ data: unknown; error: { message: string } | null }>;
// the small part of the Supabase client used here
interface Query extends Result {
  order(column: string): Query;
  range(from: number, to: number): Query;
}
export interface Db {
  from(table: string): { select(columns: string): Query };
}
/** A mistake in the request itself. The text goes back to the AI, so it can correct the request. */
export class ToolInputError extends Error {}

const PAGE = 1000;
const MAX_ROWS = 100;

// ── reading and cleaning values ───────────────────────────────────────────────

const text = (v: unknown) => String(v ?? "").trim();
const orNull = (v: unknown) => text(v) || null;
const plain = (v: unknown) =>
  text(v).normalize("NFKD").replace(/[\u0591-\u05C7]/g, "").replace(/["'״׳`]/g, "")
    .replace(/[^\p{L}\p{N}.]+/gu, " ").trim().toLowerCase();
const words = (v: unknown) => plain(v).split(/[ .]+/).filter(Boolean);
const idKey = (v: unknown) => text(v).replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();
/** Free notes sometimes contain a payment card number. It is hidden before anything leaves the server. */
export const note = (v: unknown) => orNull(text(v).replace(/\d(?:[\s\-./]?\d){10,}/g, "[מספר ארוך הוסתר]"));

function isoDate(v: unknown): string | null {
  const d = text(v).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (d) return `${d[3]}-${d[2].padStart(2, "0")}-${d[1].padStart(2, "0")}`;
  return text(v).match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? null;
}

/** Age in months, from the birth date or, without one, from the stored age ("18.10" = 18 years, 10 months). */
export function ageInMonths(row: Row, now = new Date()): number | null {
  const born = isoDate(row.gregorian_date);
  if (born) {
    const [year, month, day] = born.split("-").map(Number);
    return (now.getFullYear() - year) * 12 + now.getMonth() + 1 - month - (now.getDate() < day ? 1 : 0);
  }
  const stored = text(row.age).match(/^(\d{1,2})(?:\.(\d{1,2}))?$/);
  return stored ? Number(stored[1]) * 12 + Number(stored[2] ?? 0) : null;
}

/** The monthly price as a number; null when the field holds something else. */
const price = (v: unknown) => {
  const n = text(v).replace(/[,\s₪$]/g, "");
  return /^\d+(\.\d+)?$/.test(n) ? Number(n) : null;
};

async function readAll(db: Db, table: string, orderBy = "id", columns = "*"): Promise<Row[]> {
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db.from(table).select(columns).order(orderBy).range(from, from + PAGE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    const page = (data ?? []) as Row[];
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

/** Staff may read only these two columns of the users table. */
const readUsers = (db: Db) => readAll(db, "profiles", "id", "id, display_name");

// ── flat records ──────────────────────────────────────────────────────────────

const KINDS: Record<string, string> = {
  monthly_charge: "חיוב חודשי", manual_charge: "חיוב ידני", automatic_payment: "תשלום אוטומטי",
  manual_payment: "תשלום ידני", adjustment: "תיקון",
};

const PERSON_FIELDS = {
  name: "שם משפחה ואז פרטי", first_name: "", last_name: "", id_number: "ת\"ז או דרכון", status: "תלמיד פעיל / בוגר",
  class: "שיעור: א, ב, ג, קיבוץ, קיבוץ ב...", community: "קהילה: חסידי, ליטאי...", city: "עיר או ארץ, למשל ירושלים, ארה\"ב", street: "",
  parents_email: "המייל של אבא / אמא / ההורים. יש שדה אחד משותף לשניהם",
  home_phone: "טלפון בבית", father_phone: "נייד של אבא", mother_phone: "נייד של אמא", own_phone: "טלפון של הבוגר עצמו, רק לבוגרים", contact_phone: "טלפון של איש קשר נוסף", contact_address: "כתובת של איש קשר", fax: "",
  father_name: "שם פרטי של האב", mother_name: "שם פרטי של האם", father_id: "ת\"ז של האב", siblings: "אחים",
  birth_date: "YYYY-MM-DD", birth_month: "1-12", hebrew_birth_date: "", age: "טקסט להצגה", age_in_months: "מספר, למיון ולסינון לפי גיל (18 שנים = 216)",
  monthly_price: "מספר", price_as_written: "", payment_method: "אמצעי תשלום", currency: "ILS / USD",
  debt: "מספר, 0 אם אין חוב", credit_balance: "יתרת זכות", total_charged: "", total_paid: "",
  last_payment_date: "YYYY-MM-DD, ריק אם לא שילם מעולם", billing_start_date: "YYYY-MM-DD",
  is_engaged: "true / false", wedding_date: "YYYY-MM-DD", planned_leaving_date: "YYYY-MM-DD", left_on: "מתי עזב, לבוגרים",
  religion: "דתות. מי שרשום לו: הערך דתות או פטור", religion_studies: "", education: "חינוך", education_type: "", boarding: "פנימייה",
  payment_notes: "כל הערות התשלום", added_on: "מתי נוסף למערכת",
};
const PAYMENT_FIELDS = {
  name: "", id_number: "", status: "תלמיד פעיל / בוגר", class: "", date: "YYYY-MM-DD", month: "YYYY-MM, החודש שעבורו",
  direction: "חיוב / תשלום", kind: Object.values(KINDS).join(" / "), amount: "מספר חיובי תמיד", currency: "ILS / USD",
  entered: "אוטומטי / ידני", entered_by: "מי רשם", entered_on: "YYYY-MM-DD", note: "",
  cancelled: "true / false", cancelled_on: "", cancelled_by: "", cancellation_reason: "",
};
const CHANGE_FIELDS = {
  name: "", id_number: "", date: "YYYY-MM-DD", field: "tuition מחיר, tuition_rank אמצעי, tuition_currency מטבע, tuition_start_date תחילת חיוב",
  old_value: "", new_value: "", changed_by: "",
};
const SOURCES: Record<string, Record<string, string>> = {
  students: PERSON_FIELDS, alumni: PERSON_FIELDS, payments: PAYMENT_FIELDS, changes: CHANGE_FIELDS,
};

interface Data { students: Rec[]; alumni: Rec[]; payments: Rec[]; ids: Map<string, Rec> }

async function load(db: Db): Promise<Data> {
  const [students, alumni, balances, transactions, profiles] = await Promise.all([
    readAll(db, "students"), readAll(db, "alumni"), readAll(db, "tuition_balances", "student_id"),
    readAll(db, "tuition_transactions"), readUsers(db),
  ]);
  const users = new Map(profiles.map((p) => [text(p.id), orNull(p.display_name)]));
  const balanceOf = new Map(balances.map((b) => [text(b.student_id), Number(b.current_balance ?? 0)]));
  const ofPerson = new Map<string, Row[]>();
  for (const t of transactions) {
    if (t.cancelled_at) continue;
    const key = text(t.student_id);
    ofPerson.set(key, [...(ofPerson.get(key) ?? []), t]);
  }

  const ids = new Map<string, Rec>();
  const person = (r: Row, status: string): Rec => {
    const balance = balanceOf.get(text(r.id)) ?? 0;
    const own = ofPerson.get(text(r.id)) ?? [];
    const sum = (sign: number) => own.reduce((s, t) => s + Math.max(0, sign * Number(t.amount)), 0);
    const paidOn = own.filter((t) => Number(t.amount) > 0).map((t) => text(t.transaction_date)).sort();
    const months = ageInMonths(r);
    const birth = isoDate(r.gregorian_date);
    const rec: Rec = {
      student_id: text(r.id),
      name: `${text(r.last_name)} ${text(r.first_name)}`.trim(), first_name: orNull(r.first_name), last_name: orNull(r.last_name),
      id_number: orNull(r.passport_or_id), status,
      class: orNull(r.class_name), community: orNull(r.community), city: orNull(r.city), street: orNull(r.street), parents_email: orNull(r.email),
      home_phone: orNull(r.home_phone), father_phone: orNull(r.father_phone), mother_phone: orNull(r.mother_phone),
      own_phone: orNull(r.alumni_phone), contact_phone: orNull(r.contact_phone), contact_address: orNull(r.contact_address), fax: orNull(r.fax),
      father_name: orNull(r.father_name), mother_name: orNull(r.mother_name), father_id: orNull(r.father_id), siblings: orNull(r.siblings),
      birth_date: birth, birth_month: birth ? Number(birth.slice(5, 7)) : null, hebrew_birth_date: orNull(r.hebrew_date),
      age: months === null ? null : `${Math.floor(months / 12)} שנים ו-${months % 12} חודשים`, age_in_months: months,
      monthly_price: price(r.tuition), price_as_written: note(r.tuition), payment_method: orNull(r.tuition_rank), currency: orNull(r.tuition_currency),
      debt: Math.max(0, -balance), credit_balance: Math.max(0, balance), total_charged: sum(-1), total_paid: sum(1),
      last_payment_date: paidOn.at(-1) ?? null, billing_start_date: isoDate(r.tuition_start_date),
      is_engaged: r.is_engaged === true, wedding_date: isoDate(r.wedding_date),
      planned_leaving_date: isoDate(r.planned_graduation_date), left_on: isoDate(r.graduated_at),
      religion: orNull(r.religion), religion_studies: orNull(r.religion_studies),
      education: orNull(r.education), education_type: orNull(r.education_type), boarding: orNull(r.boarding),
      payment_notes: note([r.payment_status_notes, r.due_date_note, r.payment_method, r.finish_241023, r.end_of_year, r.credit, r.bank_transfer]
        .map(text).filter(Boolean).join(" | ")),
      added_on: isoDate(r.created_at),
    };
    ids.set(text(r.id), rec);
    return rec;
  };
  const byName = (a: Rec, b: Rec) => text(a.name).localeCompare(text(b.name), "he");
  const active = students.map((r) => person(r, "תלמיד פעיל")).sort(byName);
  const former = alumni.map((r) => person(r, "בוגר")).sort(byName);

  const payments = transactions.map((t): Rec => {
    const p = ids.get(text(t.student_id));
    return {
      student_id: text(t.student_id), name: p?.name ?? null, id_number: p?.id_number ?? null, status: p?.status ?? null, class: p?.class ?? null,
      date: isoDate(t.transaction_date), month: text(t.billing_month).slice(0, 7),
      direction: Number(t.amount) < 0 ? "חיוב" : "תשלום", kind: KINDS[text(t.transaction_type)] ?? text(t.transaction_type),
      amount: Math.abs(Number(t.amount)), currency: orNull(t.currency),
      entered: t.source === "automatic" ? "אוטומטי" : "ידני", entered_by: users.get(text(t.created_by)) ?? null, entered_on: isoDate(t.created_at),
      note: note(t.note), cancelled: Boolean(t.cancelled_at), cancelled_on: isoDate(t.cancelled_at),
      cancelled_by: users.get(text(t.cancelled_by)) ?? null, cancellation_reason: note(t.cancellation_reason),
    };
  }).sort((a, b) => text(b.date).localeCompare(text(a.date)) || byName(a, b));
  return { students: active, alumni: former, payments, ids };
}

async function changes(db: Db, ids: Map<string, Rec>): Promise<Rec[]> {
  const [log, profiles] = await Promise.all([readAll(db, "student_tuition_audit"), readUsers(db)]);
  const users = new Map(profiles.map((p) => [text(p.id), orNull(p.display_name)]));
  return log.filter((c) => c.operation === "UPDATE").map((c): Rec => ({
    student_id: text(c.student_id), name: ids.get(text(c.student_id))?.name ?? null, id_number: ids.get(text(c.student_id))?.id_number ?? null,
    date: isoDate(c.changed_at), field: text(c.field), old_value: note(c.old_value), new_value: note(c.new_value),
    changed_by: users.get(text(c.changed_by)) ?? null,
  })).reverse();
}

// ── the general query ─────────────────────────────────────────────────────────

const isEmpty = (v: Value | undefined) => v === null || v === undefined || v === "";

function compare(a: Value, b: Value): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return text(a).localeCompare(text(b), "he", { numeric: true });
}
function sameValue(have: Value, want: string, field: string): boolean {
  if (typeof have === "number") return have === Number(want.replace(/,/g, ""));
  if (field === "id_number" || field.endsWith("phone")) return idKey(have) === idKey(want);
  return plain(have) === plain(want);
}

const OPS: Record<string, (have: Value, want: string, field: string) => boolean> = {
  equals: (h, w, f) => !isEmpty(h) && sameValue(h, w, f),
  not_equals: (h, w, f) => isEmpty(h) || !sameValue(h, w, f),
  one_of: (h, w, f) => !isEmpty(h) && w.split("|").some((x) => sameValue(h, x.trim(), f)),
  contains: (h, w) => !isEmpty(h) && plain(h).includes(plain(w)),
  greater: (h, w) => !isEmpty(h) && compare(h, typeof h === "number" ? Number(w.replace(/,/g, "")) : w) > 0,
  at_least: (h, w) => !isEmpty(h) && compare(h, typeof h === "number" ? Number(w.replace(/,/g, "")) : w) >= 0,
  less: (h, w) => !isEmpty(h) && compare(h, typeof h === "number" ? Number(w.replace(/,/g, "")) : w) < 0,
  at_most: (h, w) => !isEmpty(h) && compare(h, typeof h === "number" ? Number(w.replace(/,/g, "")) : w) <= 0,
  is_empty: (h) => isEmpty(h),
  not_empty: (h) => !isEmpty(h),
};
const MONEY = ["debt", "credit_balance", "total_charged", "total_paid", "monthly_price", "amount"];

function countValues(rows: Rec[], field: string) {
  const counts = new Map<string, number>();
  for (const r of rows) {
    const v = isEmpty(r[field]) ? "(לא רשום)" : text(r[field]);
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  return [...counts].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count);
}

/** Money is always kept apart: per currency, and charges apart from payments. */
function sums(rows: Rec[], field: string) {
  const groups = new Map<string, number[]>();
  for (const r of rows) {
    const n = r[field];
    if (typeof n !== "number") continue;
    const key = [r.direction, MONEY.includes(field) ? text(r.currency) || "בלי מטבע" : null].filter(Boolean).join(" ") || "total";
    groups.set(key, [...(groups.get(key) ?? []), n]);
  }
  const round = (n: number) => Math.round(n * 100) / 100;
  return Object.fromEntries([...groups].map(([key, list]) => {
    const total = list.reduce((a, b) => a + b, 0);
    return [key, { total: round(total), average: round(total / list.length), count: list.length }];
  }));
}

/** Where else does this value appear? Helps when the AI looked in the wrong field. */
function otherFields(rows: Rec[], known: string[], value: string) {
  const want = plain(value);
  if (want.length < 2) return [];
  return known.map((f) => ({ field: f, count: rows.filter((r) => typeof r[f] === "string" && plain(r[f]).includes(want)).length }))
    .filter((x) => x.count > 0);
}

type Args = Record<string, unknown>;

async function query(db: Db, args: Args) {
  const source = text(args.source);
  const known = Object.hasOwn(SOURCES, source) ? SOURCES[source] : undefined;
  if (!known) throw new ToolInputError(`source must be one of: ${Object.keys(SOURCES).join(", ")}`);
  const field = (v: unknown) => {
    if (!Object.hasOwn(known, text(v))) throw new ToolInputError(`Unknown field "${text(v)}" in ${source}. Fields: ${Object.keys(known).join(", ")}`);
    return text(v);
  };

  const data = await load(db);
  const all = source === "changes" ? await changes(db, data.ids) : data[source as "students" | "alumni" | "payments"];
  const filters = (Array.isArray(args.filters) ? args.filters as Args[] : []).map((f) => {
    const op = text(f.op);
    if (!Object.hasOwn(OPS, op)) throw new ToolInputError(`Unknown op "${op}"`);
    return { field: field(f.field), op, value: text(f.value) };
  });
  let rows = all.filter((r) => filters.every((f) => OPS[f.op](r[f.field], f.value, f.field)));
  // a cancelled payment counts only when the question is about cancellations
  const ignoresCancelled = source === "payments" && !filters.some((f) => f.field.startsWith("cancel"));
  if (ignoresCancelled) rows = rows.filter((r) => !r.cancelled);

  const result: Record<string, unknown> = { count: rows.length };
  if (!rows.length) {
    // show what is really recorded, so a different spelling can be corrected
    const values = filters.filter((f) => ["equals", "one_of", "contains"].includes(f.op))
      .map((f) => ({ field: f.field, values: countValues(all, f.field).slice(0, 60).map((v) => v.value) }))
      .filter((v) => v.values.length < 60);
    if (values.length) {
      result.hint = "אין התאמה. לפני שעונים, לנסות שוב עם הערך כפי שהוא רשום, או בשדה אחר.";
      result.recorded_values = values;
      result.value_found_in = filters.flatMap((f) => otherFields(all, Object.keys(known), f.value).map((x) => ({ value: f.value, ...x })));
    }
    return result;
  }
  const sumField = args.sum_field ? field(args.sum_field) : null;
  if (sumField) result.sum = sums(rows, sumField);

  if (args.group_by) {
    const by = field(args.group_by);
    const groups = countValues(rows, by).map((g) => {
      if (!sumField) return g;
      return { ...g, sum: sums(rows.filter((r) => (isEmpty(r[by]) ? "(לא רשום)" : text(r[by])) === g.value), sumField) };
    });
    return { ...result, groups: groups.slice(0, MAX_ROWS), truncated: groups.length > MAX_ROWS };
  }

  const sortBy = args.sort_by ? field(args.sort_by) : null;
  if (sortBy) {
    const sign = args.descending === true ? -1 : 1;
    rows = [...rows].sort((a, b) =>
      Number(isEmpty(a[sortBy])) - Number(isEmpty(b[sortBy])) || sign * compare(a[sortBy], b[sortBy]) ||
      // the same number of months: the exact birth date decides
      (sortBy === "age_in_months" ? -sign * compare(a.birth_date, b.birth_date) : 0));
  }
  const wanted = (Array.isArray(args.fields) ? args.fields : []).map(field);
  const basic = source === "changes" ? ["name", "date", "field", "old_value", "new_value"]
    : source === "payments" ? ["name", "date", "direction", "kind", "amount", "currency"] : ["name", "id_number", "class"];
  const show = [...new Set([
    "student_id", ...(wanted.length ? wanted : basic), ...filters.map((f) => f.field), ...(sortBy ? [sortBy] : []),
  ])];
  if (show.some((f) => MONEY.includes(f)) && !show.includes("currency")) show.push("currency");
  if (show.includes("age_in_months")) show.push("age");
  const limit = Math.min(MAX_ROWS, Math.max(1, Number(args.limit) || MAX_ROWS));
  // the highest debt in shekels says nothing about the highest in dollars
  const perCurrency = sortBy && MONEY.includes(sortBy) && new Set(rows.map((r) => r.currency)).size > 1;
  const cut = (list: Rec[]) => list.slice(0, limit).map((r) => Object.fromEntries(show.map((f) => [f, r[f] ?? null])));
  if (perCurrency) {
    result.rows_by_currency = Object.fromEntries([...new Set(rows.map((r) => text(r.currency) || "בלי מטבע"))]
      .map((c) => [c, cut(rows.filter((r) => (text(r.currency) || "בלי מטבע") === c))]));
  } else {
    result.rows = cut(rows);
  }
  result.shown_all = rows.length <= limit;
  // "the three highest" when a fourth has the same value
  const ties = (list: Rec[]) => (sortBy && list.length > limit ? list.slice(limit).filter((r) => r[sortBy] === list[limit - 1][sortBy]).length : 0);
  const tied = perCurrency
    ? Object.fromEntries([...new Set(rows.map((r) => text(r.currency) || "בלי מטבע"))].map((c) => [c, ties(rows.filter((r) => (text(r.currency) || "בלי מטבע") === c))]).filter(([, n]) => n))
    : ties(rows);
  if (typeof tied === "number" ? tied : Object.keys(tied).length) result.not_shown_with_same_value_as_last = tied;
  return result;
}

const PHONES = ["home_phone", "father_phone", "mother_phone", "own_phone", "contact_phone"];
/** By ID number, phone (however it is written) or email. */
function byNumber(all: Rec[], value: unknown): Rec[] {
  const email = text(value).trim().toLowerCase();
  if (email.includes("@")) return all.filter((p) => text(p.parents_email).toLowerCase().includes(email));
  const key = idKey(value);
  if (key.length < 4 || !/\d/.test(key)) return [];
  const exact = all.filter((p) => idKey(p.id_number) === key);
  if (exact.length) return exact;
  const phone = key.replace(/^(972|0)/, "");
  if (!/^\d{7,}$/.test(phone)) return [];
  // a phone field may hold more than one number
  return all.filter((p) => PHONES.some((f) => idKey(p[f]).includes(phone)));
}

async function findPerson(db: Db, args: Args) {
  const { students, alumni } = await load(db);
  const all = [...students, ...alumni];
  const wanted = words(args.name);
  if (!wanted.length) throw new ToolInputError("name is empty");
  const brief = (list: Rec[]) => ({
    count: list.length, shown_all: list.length <= 15,
    people: list.slice(0, 15).map((p) => ({ student_id: p.student_id, name: p.name, id_number: p.id_number, class: p.class, status: p.status })),
  });
  const numbered = byNumber(all, args.name);
  if (numbered.length) return brief(numbered);
  const matching = (hit: (have: string, want: string) => boolean) =>
    all.filter((p) => { const have = words(p.name); return wanted.every((w) => have.some((h) => hit(h, w))); });
  // "the son of ...": the father's or mother's first name with the family name
  const children = all.filter((p) => [p.father_name, p.mother_name].some((parent) => {
    const have = [...words(parent), ...words(p.last_name)];
    return wanted.length > 1 && words(parent).some((w) => wanted.includes(w)) && wanted.every((w) => have.includes(w));
  }));
  const ofParent = children.length ? { others_whose_parent_has_this_name: brief(children).people } : {};
  for (const hit of [(h: string, w: string) => h === w, (h: string, w: string) => h.startsWith(w)]) {
    const found = matching(hit);
    if (found.length) return { ...brief(found), ...ofParent };
  }
  // nobody fits every word: offer people who share one of them, clearly marked
  const near = all.filter((p) => words(p.name).some((h) => wanted.some((w) => h === w || (w.length > 2 && h.startsWith(w)))));
  return { count: 0, ...ofParent, similar: brief(near).people };
}

async function getPerson(db: Db, args: Args) {
  const { ids, payments } = await load(db);
  const all = [...ids.values()];
  const wanted = words(args.person).sort().join(" ");
  const found = ids.has(text(args.person)) ? [ids.get(text(args.person))!]
    : [byNumber(all, args.person), all.filter((x) => wanted && words(x.name).sort().join(" ") === wanted)].find((l) => l.length) ?? [];
  if (found.length !== 1) throw new ToolInputError(`${found.length} people match exactly. Call find_person.`);
  const p = found[0];
  const own = payments.filter((t) => t.student_id === p.student_id);
  const cancelled = own.filter((t) => t.cancelled).length;
  return {
    ...p,
    payments_note: "24 התנועות האחרונות, בלי מבוטלות",
    payments: own.filter((t) => !t.cancelled).slice(0, 24)
      .map(({ date, month, direction, kind, amount, currency, note: n }) => ({ date, month, direction, kind, amount, currency, note: n })),
    cancelled_payments: cancelled,
  };
}

const handlers: Record<string, (db: Db, args: Args) => Promise<unknown>> = {
  find_person: findPerson, get_person: getPerson, query,
  no_data_needed: () => Promise.resolve({ reminder: "אין לך כאן נתונים. אם התשובה כוללת פרט על אדם, תשלום או מספר מהמערכת, קרא לכלי מתאים." }),
};

export async function runTool(db: Db, name: string, args: Args): Promise<unknown> {
  const handler = Object.hasOwn(handlers, name) ? handlers[name] : undefined;
  if (!handler) throw new ToolInputError(`Unknown tool: ${name}`);
  return await handler(db, args);
}

// ── what the AI is told about the tools ───────────────────────────────────────

const tool = (name: string, description: string, properties: Record<string, unknown>) => ({
  type: "function",
  function: {
    name, description, strict: true,
    parameters: { type: "object", properties, required: Object.keys(properties), additionalProperties: false },
  },
});
const describe = (fields: Record<string, string>) =>
  Object.entries(fields).map(([f, d]) => (d ? `${f} (${d})` : f)).join(", ");
const optionalField = (description: string) => ({ type: ["string", "null"], description });

export const tools = [
  tool("find_person", "חיפוש תלמיד או בוגר לפי שם, חלק משם, תעודת זהות / דרכון, מספר טלפון (גם של ההורים) או מייל. מוצא גם לפי שם של אבא או אמא.",
    { name: { type: "string", description: "השם או המספר בלבד" } }),
  tool("get_person", "כל מה שרשום על אדם אחד: פרטים אישיים, טלפונים, חוב, סך חיובים ותשלומים, הערות ותנועות אחרונות.",
    { person: { type: "string", description: "student_id, תעודת זהות או שם מלא" } }),
  tool("query", `שאילתה כללית על כל הנתונים: סינון, מיון, ספירה, קיבוץ וסיכום. לכל שאלה על יותר מאדם אחד.
מקורות ושדות:
students = תלמידים פעילים, alumni = בוגרים. שדות: ${describe(PERSON_FIELDS)}.
payments = כל החיובים והתשלומים, של תלמידים ובוגרים. "כמה שולם / נכנס" = direction תשלום, "כמה חויב" = direction חיוב. שדות: ${describe(PAYMENT_FIELDS)}. מבוטלים לא נכללים, אלא אם מסננים לפי cancelled.
changes = יומן שינויים בשכר לימוד. שדות: ${describe(CHANGE_FIELDS)}.`, {
    source: { type: "string", enum: Object.keys(SOURCES) },
    filters: {
      type: "array", description: "כל התנאים חייבים להתקיים. ריק = הכול",
      items: {
        type: "object", required: ["field", "op", "value"], additionalProperties: false,
        properties: {
          field: { type: "string" },
          op: { type: "string", enum: Object.keys(OPS) },
          value: { type: "string", description: "תאריך כ-YYYY-MM-DD. ב-one_of להפריד בין ערכים ב-|. ב-is_empty / not_empty להשאיר ריק" },
        },
      },
    },
    group_by: optionalField("שדה לספירה לפי ערכים (כמה בכל שיעור, בכל עיר). אחרת null"),
    sum_field: optionalField("שדה מספרי לסיכום ולממוצע, תמיד בנפרד לכל מטבע. אחרת null"),
    sort_by: optionalField("שדה למיון. אחרת null"),
    descending: { type: "boolean", description: "true = מהגבוה לנמוך, או מהמאוחר למוקדם" },
    fields: { type: "array", items: { type: "string" }, description: "שדות להצגה. ריק = שם, ת\"ז ושיעור" },
    limit: { type: "integer", description: "כמה שורות להחזיר, עד 100. count תמיד מונה את כולן" },
  }),
  tool("no_data_needed", "רק כשההודעה אינה שאלה על נתונים: ברכה, תודה, חשבון פשוט, בקשה לשנות נתון או נושא אחר. לעולם לא לשאלת המשך על אדם או על תשלום.", {}),
];
