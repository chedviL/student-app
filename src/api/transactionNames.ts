import { supabase } from '../lib/supabaseClient';
import type { TuitionTransaction } from '../types/tuition';

export type TxWithAuditNames = TuitionTransaction & {
  createdByName?: string;
  cancelledByName?: string;
};

export type TxWithPerson = TxWithAuditNames & {
  studentName?: string;
  isAlumni?: boolean;
};

/** The names of a list of students and alumni, by id. */
async function resolveNames(
  ids: string[]
): Promise<Map<string, { name: string; isAlumni: boolean }>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();

  const result = new Map<string, { name: string; isAlumni: boolean }>();

  // in chunks: hundreds of ids in one request make the address too long
  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += 100) chunks.push(unique.slice(i, i + 100));
  const load = async (table: 'students' | 'alumni') => {
    const res = await Promise.all(chunks.map((ids) => supabase.from(table).select('id, first_name, last_name').in('id', ids)));
    const failed = res.find((r) => r.error);
    if (failed?.error) throw new Error(failed.error.message);
    return res.flatMap((r) => r.data ?? []);
  };
  const [studentRows, alumniRows] = await Promise.all([load('students'), load('alumni')]);

  for (const r of studentRows) {
    const row = r as { id: string; first_name: string; last_name: string };
    result.set(row.id, { name: `${row.last_name} ${row.first_name}`, isAlumni: false });
  }
  // alumni fills in any ids not found in students
  for (const r of alumniRows) {
    const row = r as { id: string; first_name: string; last_name: string };
    if (!result.has(row.id)) {
      result.set(row.id, { name: `${row.last_name} ${row.first_name}`, isAlumni: true });
    }
  }

  return result;
}

/** The display names of office users, by id. */
async function resolveUserProfiles(
  ids: string[]
): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return new Map();

  const { data, error } = await supabase
    .from('profiles')
    .select('id, display_name')
    .in('id', unique);

  if (error) {
    // not critical: the transactions are shown without the user names
    console.warn('resolveUserProfiles:', error.message);
    return new Map();
  }

  const map = new Map<string, string>();
  for (const row of (data ?? [])) {
    const r = row as { id: string; display_name: string };
    map.set(r.id, r.display_name || r.id);
  }
  return map;
}

/** Adds the names of the users who created and cancelled each transaction. */
export async function addUserNames(
  transactions: TuitionTransaction[]
): Promise<TxWithAuditNames[]> {
  const userIds = transactions.flatMap((tx) =>
    [tx.createdBy, tx.cancelledBy].filter((id): id is string => Boolean(id))
  );

  const profiles = await resolveUserProfiles(userIds);

  return transactions.map((tx) => ({
    ...tx,
    createdByName:
      tx.source === 'automatic'
        ? 'מערכת אוטומטית'
        : tx.createdBy
          ? (profiles.get(tx.createdBy) ?? 'משתמש לא מזוהה')
          : '—',
    cancelledByName:
      tx.cancelledBy
        ? (profiles.get(tx.cancelledBy) ?? 'משתמש לא מזוהה')
        : undefined,
  }));
}

/** Adds the name of the student (or alumnus) and of the users who made the changes. */
export async function addNames(transactions: TuitionTransaction[]): Promise<TxWithPerson[]> {
  const [withAuditNames, people] = await Promise.all([
    addUserNames(transactions),
    resolveNames(transactions.map((tx) => tx.studentId)),
  ]);
  return withAuditNames.map((tx) => {
    const person = people.get(tx.studentId);
    return person ? { ...tx, studentName: person.name, isAlumni: person.isAlumni } : tx;
  });
}
