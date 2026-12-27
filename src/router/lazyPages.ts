import { lazyPage } from '../utils/lazyPage';

// Home and Login are the first screens a user sees, so they stay in the main
// bundle. Every other page is downloaded on demand — and prefetched while the
// browser is idle right after login, so navigating still feels instant.
const pageImports = {
  search:      () => import('../pages/SearchStudentPage'),
  database:    () => import('../pages/DatabasePage'),
  edit:        () => import('../pages/EditPage'),
  studentCard: () => import('../pages/StudentCardPage'),
  tuition:     () => import('../pages/TuitionPage'),
  alumni:      () => import('../pages/AlumniPage'),
  alumniCard:  () => import('../pages/AlumniCardPage'),
  payments:    () => import('../pages/PaymentsPage'),
  engaged:     () => import('../pages/EngagedPage'),
  ai:          () => import('../pages/AIAssistantPage'),
  feedback:    () => import('../pages/FeedbackPage'),
  setPassword: () => import('../pages/SetPasswordPage'),
  maintenance: () => import('../pages/MaintenancePage'),
};

export const SearchStudentPage = lazyPage(pageImports.search);
export const DatabasePage      = lazyPage(pageImports.database);
export const EditPage          = lazyPage(pageImports.edit);
export const StudentCardPage   = lazyPage(pageImports.studentCard);
export const TuitionPage       = lazyPage(pageImports.tuition);
export const AlumniPage        = lazyPage(pageImports.alumni);
export const AlumniCardPage    = lazyPage(pageImports.alumniCard);
export const PaymentsPage      = lazyPage(pageImports.payments);
export const EngagedPage       = lazyPage(pageImports.engaged);
export const AIAssistantPage   = lazyPage(pageImports.ai);
export const FeedbackPage      = lazyPage(pageImports.feedback);
export const SetPasswordPage   = lazyPage(pageImports.setPassword);
export const MaintenancePage   = lazyPage(pageImports.maintenance);

/** Downloads the other pages in the background, while the browser is idle. */
export function prefetchPages() {
  const run = () => {
    Object.entries(pageImports).forEach(([name, load]) => {
      if (name !== 'maintenance') load().catch(() => {});
    });
  };
  const w = window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number };
  if (w.requestIdleCallback) w.requestIdleCallback(run, { timeout: 3000 });
  else window.setTimeout(run, 1500);
}
