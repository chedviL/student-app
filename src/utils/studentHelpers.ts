import type { Student } from "../types/student";

/** Finds the person in the page address, which holds the ID number or the internal id. */
export function findByIdOrPassport<Person extends Student>(people: Person[], key: string | undefined): Person | null {
  if (!key) return null;
  return people.find((p) => (p.passportOrId && String(p.passportOrId) === key) || String(p.id) === key) ?? null;
}

/**
 * Only the fields that were changed in the draft.
 * Fields the user did not touch are never sent, so an old value on the screen
 * cannot overwrite something that was changed in the database meanwhile.
 */
export function diffStudent(original: Student, draft: Partial<Student>): Partial<Student> {
  const patch: Partial<Student> = {};
  for (const key of Object.keys(draft) as (keyof Student)[]) {
    if (key === "id") continue;
    const before = original[key] ?? "";
    const after = draft[key] ?? "";
    if (before !== after) (patch as Record<string, unknown>)[key] = draft[key];
  }
  // full_name is stored separately in the database; keep it in step with the name
  if ("firstName" in patch || "lastName" in patch) {
    patch.fullName = `${patch.lastName ?? original.lastName ?? ""} ${patch.firstName ?? original.firstName ?? ""}`.trim();
  }
  return patch;
}
