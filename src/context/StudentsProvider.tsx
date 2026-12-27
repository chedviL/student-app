import type { ReactNode } from 'react';
import { getStudents, mapRow } from '../api/studentsApi';
import { useLiveList } from '../hooks/useLiveList';
import type { Student } from '../types/student';
import { StudentsContext } from './StudentsContext';

const SOURCE = {
  table: 'students' as const,
  load: () => getStudents(),
  mapRow: (row: Record<string, unknown>): Student => mapRow(row),
};

export function StudentsProvider({ children }: { children: ReactNode }) {
  const { items: students, ...rest } = useLiveList(SOURCE);
  return <StudentsContext.Provider value={{ students, ...rest }}>{children}</StudentsContext.Provider>;
}
