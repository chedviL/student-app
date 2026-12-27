import { createContext, useContext } from 'react';

export interface ToastApi {
  success: (text: string) => void;
  error: (text: string) => void;
}

export const ToastContext = createContext<ToastApi | null>(null);

const noop: ToastApi = { success: () => {}, error: () => {} };

/** Shows a short "saved" or "failed" message at the bottom of the screen. */
export function useToast(): ToastApi {
  // without a provider (single components in tests) messages are simply not shown
  return useContext(ToastContext) ?? noop;
}
