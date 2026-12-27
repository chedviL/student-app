import { createContext, useContext } from 'react';
import type { Alumni } from '../types/student';

export interface AlumniState {
  alumni: Alumni[];
  loading: boolean;
  error: string;
  lastUpdated: Date | null;
  refresh: () => Promise<void>;
  /** The "local" actions change only the list on screen, after the database was already updated */
  updateLocal: (updated: Alumni) => void;
  addLocal: (alumnus: Alumni) => void;
}

export const AlumniContext = createContext<AlumniState | null>(null);

/** The list of alumni, shared by all screens. */
export function useAlumni(): AlumniState {
  const state = useContext(AlumniContext);
  if (!state) throw new Error('useAlumni must be used inside <AlumniProvider>');
  return state;
}
