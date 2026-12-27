import { MotionConfig } from 'framer-motion';
import AppRouter from './router/AppRouter';
import { StudentsProvider } from './context/StudentsProvider';
import { AlumniProvider } from './context/AlumniProvider';
import { AuthProvider } from './context/AuthProvider';
import { ToastProvider } from './context/ToastProvider';

function App() {
  return (
    <AuthProvider>
      <StudentsProvider>
        <AlumniProvider>
          {/* respects the OS "reduce motion" setting */}
          <MotionConfig reducedMotion="user">
            <ToastProvider>
              <AppRouter />
            </ToastProvider>
          </MotionConfig>
        </AlumniProvider>
      </StudentsProvider>
    </AuthProvider>
  );
}

export default App;