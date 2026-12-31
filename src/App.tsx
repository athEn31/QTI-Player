import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import LandingPage from './pages/LandingPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import './styles/global.css';

const HtmlViewer = lazy(() => import('./pages/HtmlViewer'));
const RenderPage = lazy(() => import('./pages/RenderPage'));
const GeneratePage = lazy(() => import('./pages/GeneratePage'));
const FeaturesPage = lazy(() => import('./pages/FeaturesPage'));
const HowItWorksPage = lazy(() => import('./pages/HowItWorksPage'));
const FaqPage = lazy(() => import('./pages/FaqPage'));
const AboutPage = lazy(() => import('./pages/AboutPage'));
const ComingSoonPage = lazy(() => import('./pages/ComingSoonPage'));
const GraphStudioPage = lazy(() => import('./pages/GraphStudioPage'));
const SnippetLibraryPage = lazy(() => import('./pages/SnippetLibraryPage'));
const WorksheetExportPage = lazy(() => import('./pages/WorksheetExportPage'));
const AccessibilityCheckerPage = lazy(() => import('./pages/AccessibilityCheckerPage'));

const RouteMetaUpdater: React.FC = () => {
  const location = useLocation();

  useEffect(() => {
    document.documentElement.setAttribute('data-path', location.pathname);
  }, [location.pathname]);

  return null;
};

const App: React.FC = () => {
  return (
    <ErrorBoundary name="App">
      <Router>
        <RouteMetaUpdater />
        <Suspense fallback={<div className="route-loading">Loading...</div>}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/html" element={<HtmlViewer />} />
            <Route path="/features" element={<FeaturesPage />} />
            <Route path="/how-it-works" element={<HowItWorksPage />} />
            <Route path="/faq" element={<FaqPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route
              path="/render"
              element={
                <ErrorBoundary name="RenderPage">
                  <RenderPage />
                </ErrorBoundary>
              }
            />
            <Route
              path="/generate"
              element={
                <ErrorBoundary name="GeneratePage">
                  <GeneratePage />
                </ErrorBoundary>
              }
            />
            <Route path="/tools/graph-studio" element={<GraphStudioPage />} />
            <Route path="/tools/snippet-library" element={<SnippetLibraryPage />} />
            <Route path="/tools/pdf-worksheet-export" element={<WorksheetExportPage />} />
            <Route path="/tools/accessibility-checker" element={<AccessibilityCheckerPage />} />
            <Route path="/tools/:slug" element={<ComingSoonPage />} />
          </Routes>
        </Suspense>
      </Router>
    </ErrorBoundary>
  );
};

export default App;
