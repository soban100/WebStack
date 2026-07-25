import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Dashboard } from './views/Dashboard';
import { ProjectDetailPage } from './views/ProjectDetailPage';
import { TrashPage } from './views/TrashPage';
import { ClientTrackPage } from './views/ClientTrackPage';
import { LoginPage } from './views/LoginPage';
import { ProtectedRoute } from './components/ProtectedRoute';
import ErrorBoundary from './components/ErrorBoundary';

// Page transition wrapper
const pageTransition = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -10 },
  transition: { duration: 0.4, ease: [0.25, 0.1, 0.25, 1] as const }
};

function AnimatedRoutes() {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        {/* Public Routes */}
        <Route 
          path="/login" 
          element={
            <motion.div {...pageTransition} className="min-h-screen">
              <LoginPage />
            </motion.div>
          } 
        />
        <Route
          path="/track/:id"
          element={
            <motion.div {...pageTransition} className="min-h-screen">
              <ClientTrackPage />
            </motion.div>
          }
        />

        {/* Protected Routes */}
        <Route 
          path="/" 
          element={
            <ProtectedRoute>
              <ErrorBoundary>
                <motion.div {...pageTransition} className="min-h-screen">
                  <Dashboard />
                </motion.div>
              </ErrorBoundary>
            </ProtectedRoute>
          } 
        />
        <Route 
          path="/project/:projectId" 
          element={
            <ProtectedRoute>
              <motion.div {...pageTransition} className="min-h-screen">
                <ProjectDetailPage />
              </motion.div>
            </ProtectedRoute>
          } 
        />
        <Route
          path="/trash"
          element={
            <ProtectedRoute>
              <motion.div {...pageTransition} className="min-h-screen">
                <TrashPage />
              </motion.div>
            </ProtectedRoute>
          }
        />
      </Routes>
    </AnimatePresence>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="bg-[#050505] min-h-screen">
        <AnimatedRoutes />
      </div>
    </BrowserRouter>
  );
}
