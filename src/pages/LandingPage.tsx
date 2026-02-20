import React from 'react';
import { useNavigate } from 'react-router-dom';
import { usePageMeta } from '../hooks/usePageMeta';
import './LandingPage.css';
import AdBanner from '../components/AdBanner';

const LandingPage: React.FC = () => {
  const navigate = useNavigate();

  usePageMeta({
    title: 'QTI Elite - Render & Generate Assessment Items',
    description: 'QTI Elite is a modern QTI 3.0 player and generator with compliance reporting, inline preview, multi-item tests, and exportable results. Perfect for assessment authors.',
    keywords: 'QTI, assessment, question bank, QTI player, QTI builder, e-learning, educational assessment, QTI 3.0, test items',
    canonicalUrl: 'https://qti-elite.com/',
    ogTitle: 'QTI Elite - Assessment Rendering & Generation Platform',
    ogDescription: 'Render, build, and validate QTI assessment items in one studio. Modern QTI player with compliance reporting and exportable results.'
  });

  return (
    <div className="landing-container">
      <header className="hero">
        <div className="hero-left">
          <div className="brand-row">
            <img src="/logo.png" alt="QTI Elite Logo" className="app-logo" />
            <span className="brand-name">QTI Elite</span>
          </div>
          <div className="hero-badge">QTI 3.0 ready</div>
          <h1>Render, build, and validate assessment items in one focused studio.</h1>
          <p>
            A modern QTI player and generator with compliance reporting, inline preview,
            multi-item tests, and exportable results. Built for authors who ship.
          </p>
          <div className="hero-actions">
            <button className="btn-primary" onClick={() => navigate('/render')}>Render XML</button>
            <button className="btn-secondary" onClick={() => navigate('/generate')}>Create Item</button>
          </div>
          <div className="hero-meta">
            <div>
              <span className="meta-label">Modes</span>
              <span className="meta-value">Render, Generate, Test</span>
            </div>
            <div>
              <span className="meta-label">Exports</span>
              <span className="meta-value">XML, JSON, CSV</span>
            </div>
          </div>
        </div>
        <div className="hero-right">
          <div className="hero-card">
            <div className="card-tag">Live Preview</div>
            <h3>Drop in XML and see it behave</h3>
            <p>Inline interactions, feedback, timers, and tests render instantly.</p>
            <div className="hero-stats">
              <div>
                <span className="stat-value">9</span>
                <span className="stat-label">Interaction Types</span>
              </div>
              <div>
                <span className="stat-value">3</span>
                <span className="stat-label">Preview Themes</span>
              </div>
            </div>
            <button className="btn-ghost" onClick={() => navigate('/render')}>Open Renderer</button>
          </div>
          <div className="hero-card accent">
            <div className="card-tag">Builder</div>
            <h3>Design items with structure</h3>
            <p>Build QTI with prompts, scoring, and export in seconds.</p>
            <button className="btn-ghost light" onClick={() => navigate('/generate')}>Open Builder</button>
          </div>
        </div>
      </header>

      <section className="feature-grid">
        <div className="feature-card">
          <h4>Compliance Report</h4>
          <p>Instant QA with supported and unsupported interaction checks and schema hints.</p>
        </div>
        <div className="feature-card">
          <h4>Assessment Tests</h4>
          <p>Multi-item navigation, section timers, and review mode for full test flows.</p>
        </div>
        <div className="feature-card">
          <h4>Explain My XML</h4>
          <p>Readable summaries of interactions and response declarations.</p>
        </div>
        <div className="feature-card">
          <h4>Shareable Demos</h4>
          <p>Generate a URL that loads your XML instantly for quick reviews.</p>
        </div>
        <div className="feature-card">
          <h4>Export Results</h4>
          <p>Download JSON or CSV with per-interaction correctness.</p>
        </div>
        <div className="feature-card">
          <h4>Themeable Player</h4>
          <p>Switch between Classic, Slate, and Sunrise preview styles.</p>
        </div>
      </section>

      {/* Landing Page Ad (below hero cards) */}
      <div style={{ maxWidth: '960px', margin: '0 auto', padding: '0 1.5rem' }}>
        <AdBanner slot="1111111111" format="horizontal" />
      </div>

      <footer className="landing-footer">
        <div className="footer-content">
          <div className="footer-brand">
            <img src="/logo.png" alt="QTI Elite Logo" className="footer-logo" />
            <div>
              <h3>QTI Elite</h3>
              <p>Built for authoring teams and assessment platforms.</p>
            </div>
          </div>
          <div className="footer-address">
            <p>123 Innovation Drive</p>
            <p>Tech Valley, CA 94043</p>
            <p>United States</p>
            <p className="contact-email">contact@qtielite.com</p>
          </div>
        </div>
        {/* Footer Ad */}
        <AdBanner slot="2222222222" format="horizontal" style={{ marginBottom: '0.5rem' }} />
        <div className="footer-copyright">
          <p>&copy; 2026 QTI Elite. Powered by advanced rendering technology.</p>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
