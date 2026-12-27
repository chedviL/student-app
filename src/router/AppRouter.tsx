import { Suspense, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import ErrorBoundary from '../components/common/ErrorBoundary';
import { Splash } from '../components/common/Loading';
import { useAuth } from '../context/AuthContext';
import HomePage from '../pages/HomePage';
import LoginPage from '../pages/LoginPage';
import { mustChoosePassword } from '../utils/passwordLink';
import AppLayout from './AppLayout';
import {
  AIAssistantPage, AlumniCardPage, AlumniPage, DatabasePage, EditPage, EngagedPage, FeedbackPage,
  MaintenancePage, PaymentsPage, SearchStudentPage, SetPasswordPage, StudentCardPage, TuitionPage,
} from './lazyPages';
import ScrollManager from './ScrollManager';

/** true = everyone sees the maintenance screen instead of the site */
const MAINTENANCE_MODE = false;

function AppRoutes() {
  const { session, loading } = useAuth();
  // came from an invite or a password-reset link: choose a password before anything else
  const [choosing, setChoosing] = useState(mustChoosePassword);

  if (loading) return <Splash />;

  if (session && choosing) {
    return (
      <Suspense fallback={<Splash />}>
        <SetPasswordPage onDone={() => setChoosing(false)} />
      </Suspense>
    );
  }

  return (
    <Routes>
      <Route path='/login' element={session ? <Navigate to='/' replace /> : <LoginPage />} />
      <Route
        path='/set-password'
        element={
          session ? (
            <Suspense fallback={<Splash />}><SetPasswordPage /></Suspense>
          ) : (
            <Navigate to='/login' replace />
          )
        }
      />

      <Route element={<AppLayout />}>
        <Route path='/' element={<HomePage />} />
        <Route path='/search' element={<SearchStudentPage />} />
        <Route path='/database' element={<DatabasePage />} />
        <Route path='/edit' element={<EditPage />} />
        <Route path='/student/:studentId' element={<StudentCardPage />} />
        <Route path='/student/:studentId/tuition' element={<TuitionPage />} />
        <Route path='/alumni' element={<AlumniPage />} />
        <Route path='/alumni/:alumniId' element={<AlumniCardPage />} />
        <Route path='/payments' element={<PaymentsPage />} />
        <Route path='/engaged' element={<EngagedPage />} />
        <Route path='/ai' element={<AIAssistantPage />} />
        <Route path='/feedback' element={<FeedbackPage />} />
      </Route>

      <Route path='*' element={<Navigate to='/' replace />} />
    </Routes>
  );
}

export default function AppRouter() {
  if (MAINTENANCE_MODE) {
    return (
      <Suspense fallback={<Splash />}>
        <MaintenancePage />
      </Suspense>
    );
  }

  return (
    <BrowserRouter>
      <ErrorBoundary>
        <ScrollManager />
        <AppRoutes />
      </ErrorBoundary>
    </BrowserRouter>
  );
}
