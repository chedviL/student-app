import { Suspense, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import ErrorBoundary from '../components/common/ErrorBoundary';
import Loading from '../components/common/Loading';
import Navbar from '../components/common/Navbar';
import { prefetchPages } from './lazyPages';
import ProtectedRoute from './ProtectedRoute';

/**
 * Shell for every logged-in page. The Navbar lives here, OUTSIDE the page, so it
 * is mounted once and never flickers or re-fetches on navigation. While a page's
 * code is downloading only the content area shows a loader.
 */
export default function AppLayout() {
  const { pathname } = useLocation();

  useEffect(() => {
    prefetchPages();
  }, []);

  return (
    <ProtectedRoute>
      <Navbar />
      <Suspense fallback={<Loading />}>
        {/* keyed fade-in: new page appears immediately, no waiting for an exit animation */}
        <div key={pathname} className='page-fade'>
          <ErrorBoundary>
            <Outlet />
          </ErrorBoundary>
        </div>
      </Suspense>
    </ProtectedRoute>
  );
}
