import type { Student } from '../types/student';
import { supabase } from '../lib/supabaseClient';
import { dbErrorMessage } from '../utils/dbErrors';
import { normalizePrice } from '../utils/tuitionRules';
import { assertCurrencyChangeSafe } from './currencyGuard';

/** Always text, so a phone number keeps its first zero */
function s(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val);
}

/** Database row (snake_case) → Student (camelCase) */
export function mapRow(row: Record<string, unknown>): Student {
  return {
    id: s(row.id),
    firstName: s(row.first_name),
    lastName: s(row.last_name),
    fullName: s(row.full_name),
    className: s(row.class_name),
    community: s(row.community),
    hebrewDate: s(row.hebrew_date),
    gregorianDate: s(row.gregorian_date),
    age: s(row.age),
    passportOrId: s(row.passport_or_id),
    fatherId: s(row.father_id),
    homePhone: s(row.home_phone),
    fatherPhone: s(row.father_phone),
    motherPhone: s(row.mother_phone),
    contactPhone: s(row.contact_phone),
    fatherName: s(row.father_name),
    motherName: s(row.mother_name),
    city: s(row.city),
    street: s(row.street),
    contactAddress: s(row.contact_address),
    email: s(row.email),
    fax: s(row.fax),
    tuition: s(row.tuition),
    tuitionRank: s(row.tuition_rank),
    tuitionCurrency: row.tuition_currency ? String(row.tuition_currency) : null,
    // tuition_start_date is type date in DB — Supabase returns YYYY-MM-DD string or null
    tuitionStartDate: row.tuition_start_date ? String(row.tuition_start_date) : null,
    plannedGraduationDate: row.planned_graduation_date ? String(row.planned_graduation_date) : null,
    // undefined when the column is not in the row (DB update not installed yet) —
    // then a save never sends these fields
    isEngaged: 'is_engaged' in row ? row.is_engaged === true : undefined,
    weddingDate: 'wedding_date' in row ? (row.wedding_date ? String(row.wedding_date) : null) : undefined,
    siblings: s(row.siblings),
    dueDateNote: s(row.due_date_note),
    paymentMethod: s(row.payment_method),
    paymentStatusNotes: s(row.payment_status_notes),
    finish241023: s(row.finish_241023),
    endOfYear: s(row.end_of_year),
    credit: s(row.credit),
    bankTransfer: s(row.bank_transfer),
    boarding: s(row.boarding),
    education: s(row.education),
    educationType: s(row.education_type),
    religion: s(row.religion),
    religionStudies: s(row.religion_studies),
  };
}

/**
 * Student (camelCase) → database row (snake_case).
 *
 * Important for partial updates: a field that was not sent (undefined) must be
 * left out of the row and never become NULL. It once did, and every partial
 * update (group edit, a price change) erased the billing start date, so the
 * student stopped being charged.
 *
 * An empty start date is sent as NULL: a form that shows the field was cleared
 * (the database refuses it for office users, see migration v5).
 */
export function mapToRow(student: Partial<Student>): Record<string, unknown> {
  const row: Record<string, unknown> = {
    first_name: student.firstName,
    last_name: student.lastName,
    full_name: student.fullName,
    class_name: student.className,
    community: student.community,
    hebrew_date: student.hebrewDate,
    gregorian_date: student.gregorianDate,
    age: student.age,
    // unique in the database: an empty one must be NULL, or the second person without an ID is refused
    passport_or_id: student.passportOrId === undefined ? undefined : (student.passportOrId ?? '').trim() || null,
    father_id: student.fatherId,
    home_phone: student.homePhone,
    father_phone: student.fatherPhone,
    mother_phone: student.motherPhone,
    contact_phone: student.contactPhone,
    father_name: student.fatherName,
    mother_name: student.motherName,
    city: student.city,
    street: student.street,
    contact_address: student.contactAddress,
    email: student.email,
    fax: student.fax,
    tuition: student.tuition,
    tuition_rank: student.tuitionRank,
    tuition_currency: student.tuitionCurrency,
    tuition_start_date:
      student.tuitionStartDate === undefined
        ? undefined
        : student.tuitionStartDate === ''
          ? null
          : student.tuitionStartDate,
    // undefined → not sent; "" or null → cleared (cancel a planned leaving date)
    planned_graduation_date:
      student.plannedGraduationDate === undefined ? undefined : student.plannedGraduationDate || null,
    is_engaged: student.isEngaged,
    // undefined → not sent; "" or null → cleared
    wedding_date: student.weddingDate === undefined ? undefined : student.weddingDate || null,
    due_date_note: student.dueDateNote,
    payment_method: student.paymentMethod,
    payment_status_notes: student.paymentStatusNotes,
    finish_241023: student.finish241023,
    end_of_year: student.endOfYear,
    credit: student.credit,
    bank_transfer: student.bankTransfer,
    boarding: student.boarding,
    education: student.education,
    education_type: student.educationType,
    religion: student.religion,
    religion_studies: student.religionStudies,
  };
  // removed here on purpose, not left to the way JSON treats undefined
  for (const key of Object.keys(row)) {
    if (row[key] === undefined) delete row[key];
  }
  return row;
}

export async function getStudents(): Promise<Student[]> {
  const { data, error } = await supabase
    .from('students')
    .select('*')
    .order('last_name', { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []).map(mapRow);
}

function withCleanPrice<T extends Partial<Student>>(student: T): T {
  return student.tuition === undefined ? student : { ...student, tuition: normalizePrice(student.tuition) };
}

export async function createStudent(student: Omit<Student, 'id'>): Promise<Student> {
  const { data, error } = await supabase
    .from('students')
    .insert(mapToRow(withCleanPrice(student)))
    .select()
    .single();

  if (error) throw new Error(dbErrorMessage(error));
  return mapRow(data);
}

/** Updates only the fields that were sent */
export async function updateStudent(id: string, student: Partial<Student>): Promise<Student> {
  const row = mapToRow(withCleanPrice(student));
  if (Object.keys(row).length === 0) {
    throw new Error('לא נשלחו שדות לעדכון');
  }
  if (student.tuitionCurrency !== undefined) await assertCurrencyChangeSafe(id, student.tuitionCurrency);
  const { data, error } = await supabase
    .from('students')
    .update(row)
    .eq('id', id)
    .select()
    .single();

  if (error) throw new Error(dbErrorMessage(error));
  return mapRow(data);
}
