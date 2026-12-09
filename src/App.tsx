import React, { Suspense, lazy } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { PsiProvider } from './context/PsiContext';
import { SidebarLayout } from './components/SidebarLayout';
import { LandingPage } from './pages/LandingPage';

const ComposerPage = lazy(() =>
  import('./pages/ComposerPage').then((m) => ({ default: m.ComposerPage }))
);
const StatePage = lazy(() =>
  import('./pages/StatePage').then((m) => ({ default: m.StatePage }))
);
const LabPage = lazy(() =>
  import('./pages/LabPage').then((m) => ({ default: m.LabPage }))
);
const TerminalPage = lazy(() =>
  import('./pages/TerminalPage').then((m) => ({ default: m.TerminalPage }))
);
const NoisePage = lazy(() =>
  import('./pages/NoisePage').then((m) => ({ default: m.NoisePage }))
);
const ResearchPage = lazy(() =>
  import('./pages/ResearchPage').then((m) => ({ default: m.ResearchPage }))
);
const AcademyPage = lazy(() =>
  import('./pages/AcademyPage').then((m) => ({ default: m.AcademyPage }))
);

const LoadingFallback: React.FC = () => (
  <div
    style={{
      padding: 48,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 12,
      color: 'var(--psi-text-secondary)',
    }}
  >
    <span className="font-serif" style={{ fontSize: 28, color: 'var(--psi-accent-gold)' }}>
      ψ
    </span>
    <span className="font-mono" style={{ fontSize: 12.5 }}>
      Initializing quantum module…
    </span>
  </div>
);

const WorkspaceRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <SidebarLayout>
    <Suspense fallback={<LoadingFallback />}>{children}</Suspense>
  </SidebarLayout>
);

export const App: React.FC = () => {
  return (
    <PsiProvider>
      <HashRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route
            path="/composer"
            element={
              <WorkspaceRoute>
                <ComposerPage />
              </WorkspaceRoute>
            }
          />
          <Route
            path="/state"
            element={
              <WorkspaceRoute>
                <StatePage />
              </WorkspaceRoute>
            }
          />
          <Route
            path="/lab"
            element={
              <WorkspaceRoute>
                <LabPage />
              </WorkspaceRoute>
            }
          />
          <Route
            path="/terminal"
            element={
              <WorkspaceRoute>
                <TerminalPage />
              </WorkspaceRoute>
            }
          />
          <Route
            path="/noise"
            element={
              <WorkspaceRoute>
                <NoisePage />
              </WorkspaceRoute>
            }
          />
          <Route
            path="/research"
            element={
              <WorkspaceRoute>
                <ResearchPage />
              </WorkspaceRoute>
            }
          />
          <Route
            path="/academy"
            element={
              <WorkspaceRoute>
                <AcademyPage />
              </WorkspaceRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </HashRouter>
    </PsiProvider>
  );
};

export default App;
