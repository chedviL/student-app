import { createContext, useContext } from 'react';
import type { Student } from '../types/student';

export interface StudentsState {
  students: Student[];
  loading: boolean;
  error: string;
  lastUpdated: Date | null;
  refresh: () => Promise<void>;
  /** The three "local" actions change only the list on screen, after the database was already updated */
  updateLocal: (updated: Student) => void;
  removeLocal: (id: string) => void;
  addLocal: (student: Student) => void;
}

export const StudentsContext = createContext<StudentsState | null>(null);

/** The list of students, shared by all screens. */
export function useStudents(): StudentsState {
  const state = useContext(StudentsContext);
  if (!state) throw new Error('useStudents must be used inside <StudentsProvider>');
  return state;
}
