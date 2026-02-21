import React from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { usePageMeta } from '../hooks/usePageMeta';
import SiteHeader from '../components/SiteHeader';
import './LandingPage.css';
import AdBanner from '../components/AdBanner';

const LandingPage: React.FC = () => {
  const navigate = useNavigate();

  usePageMeta({
    title: 'QTI Converter & Player | Convert CSV to QTI & JSON Online',
    description: 'Upload CSV, Excel or Google Sheets and instantly convert quiz questions into QTI or structured JSON format. Built for educators and LMS platforms.',
    keywords: 'QTI converter, convert CSV to QTI, online QTI generator, QTI quiz tool, QTI player, QTI JSON',
    canonicalUrl: 'https://qti-player-phi.vercel.app/',
    ogTitle: 'QTI Converter & Player | Convert CSV to QTI & JSON Online',
    ogDescription: 'Upload CSV, Excel or Google Sheets and instantly convert quiz questions into QTI or structured JSON format. Built for educators and LMS platforms.'
  });

  return (
    <div className="landing-container">
      <SiteHeader />

      <header className="hero">
        <div className="hero-left">
          <div className="hero-badge">CSV to QTI in minutes</div>
          <h2>From spreadsheets to QTI and JSON without the busywork.</h2>
          <p>
            Upload CSV, Excel, or Google Sheets and transform question banks into structured QTI XML or JSON.
            Validate items, preview interactions, and ship content to any LMS with confidence.
          </p>
          <div className="hero-actions">
            <button
              className="btn-primary"
              onClick={() => navigate('/generate')}
              aria-label="Open QTI converter and generator"
            >
              Convert Questions
            </button>
            <button
              className="btn-secondary"
              onClick={() => navigate('/render')}
              aria-label="Open QTI player and validator"
            >
              Open QTI Player
            </button>
          </div>
        </div>
        <div className="hero-right">
          <div className="hero-card">
            <div className="card-tag">Converter</div>
            <h3>Map columns to QTI fields</h3>
            <p>Turn spreadsheet rows into reusable questions with scoring, feedback, and metadata.</p>
            <div className="hero-stats">
              <div>
                <span className="stat-value">CSV</span>
                <span className="stat-label">Spreadsheet Ready</span>
              </div>
              <div>
                <span className="stat-value">JSON</span>
                <span className="stat-label">Structured Output</span>
              </div>
            </div>
            <button className="btn-ghost" onClick={() => navigate('/generate')} aria-label="Open converter">
              Open Converter
            </button>
          </div>
          <div className="hero-card accent">
            <div className="card-tag">Player</div>
            <h3>Preview QTI items instantly</h3>
            <p>Render QTI XML, validate interactions, and verify scoring before you publish.</p>
            <button className="btn-ghost light" onClick={() => navigate('/render')} aria-label="Open QTI player">
              Open Player
            </button>
          </div>
        </div>
      </header>

      <section className="hero-meta" aria-label="Product highlights">
        <div>
          <span className="meta-label">Inputs</span>
          <span className="meta-value">CSV, Excel, Google Sheets</span>
        </div>
        <div>
          <span className="meta-label">Outputs</span>
          <span className="meta-value">QTI XML, Structured JSON</span>
        </div>
        <div>
          <span className="meta-label">Best For</span>
          <span className="meta-value">Schools, coaching, edtech</span>
        </div>
      </section>

      <section className="feature-grid">
        <div className="feature-card">
          <h4>Spreadsheet Templates</h4>
          <p>Work from CSV, Excel, or Google Sheets and keep columns aligned to QTI structures.</p>
        </div>
        <div className="feature-card">
          <h4>Online QTI Generator</h4>
          <p>Build and export QTI XML or JSON without manual edits or broken tags.</p>
        </div>
        <div className="feature-card">
          <h4>QTI Player Preview</h4>
          <p>See each interaction render correctly before sharing with your LMS team.</p>
        </div>
        <div className="feature-card">
          <h4>Validation Checks</h4>
          <p>Spot missing identifiers, scoring rules, and interaction metadata fast.</p>
        </div>
        <div className="feature-card">
          <h4>Reusable Item Banks</h4>
          <p>Keep question banks consistent across courses and assessment programs.</p>
        </div>
        <div className="feature-card">
          <h4>Team Friendly Exports</h4>
          <p>Share QTI or JSON outputs with authors, reviewers, and LMS admins.</p>
        </div>
      </section>

      <div style={{ maxWidth: '960px', margin: '0 auto', padding: '0 1.5rem' }}>
        <AdBanner slot="1111111111" format="horizontal" />
      </div>

      <footer className="landing-footer">
        <div className="footer-content">
          <div className="footer-brand">
            <img src="/logo.png" alt="QTI Converter & Player logo" className="footer-logo" width={42} height={42} loading="lazy" />
            <div>
              <h3>QTI Converter & Player</h3>
              <p>Built for educators and assessment platforms.</p>
            </div>
          </div>
          <div className="footer-links">
            <Link to="/features">Features</Link>
            <Link to="/how-it-works">How It Works</Link>
            <Link to="/faq">FAQ</Link>
            <Link to="/about">About</Link>
          </div>
          <div className="footer-address">
            <p>123 Learning Drive</p>
            <p>Knowledge City, CA 94043</p>
            <p>United States</p>
            <p className="contact-email">hello@qticonverter.com</p>
          </div>
        </div>
        <AdBanner slot="2222222222" format="horizontal" style={{ marginBottom: '0.5rem' }} />
        <div className="footer-copyright">
          <p>&copy; 2026 QTI Converter & Player. Built for modern assessment workflows.</p>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
