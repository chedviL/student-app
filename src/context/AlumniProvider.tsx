import type { ReactNode } from 'react';
import { getAlumni, mapRow } from '../api/alumniApi';
import { useLiveList } from '../hooks/useLiveList';
import type { Alumni } from '../types/student';
import { AlumniContext } from './AlumniContext';

const SOURCE = {
  table: 'alumni' as const,
  load: () => getAlumni(),
  mapRow: (row: Record<string, unknown>): Alumni => mapRow(row),
};

export function AlumniProvider({ children }: { children: ReactNode }) {
  const { items: alumni, ...rest } = useLiveList(SOURCE);
  return <AlumniContext.Provider value={{ alumni, ...rest }}>{children}</AlumniContext.Provider>;
}
