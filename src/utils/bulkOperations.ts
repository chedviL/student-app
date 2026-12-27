/** What a group edit does to a number: set it, or calculate from the value each student has. */
export type BulkOperation = 'set' | 'add' | 'subtract' | 'multiply';

/**
 * The new value of one student.
 * Undefined: there is no number to calculate from. The student is then left as is, never treated as 0.
 */
export function applyOperation(current: string, operation: BulkOperation, input: string): string | undefined {
  if (operation === 'set') return input;
  if (!/^\d+(\.\d+)?$/.test((current ?? '').trim())) return undefined;

  const a = parseFloat(current);
  const b = parseFloat(input) || 0;
  const result = operation === 'add' ? a + b : operation === 'subtract' ? a - b : a * b;
  return String(Math.round(result * 1000) / 1000);
}
