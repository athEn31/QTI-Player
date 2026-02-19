import React from 'react';
import { useNavigate } from 'react-router-dom';
import './LandingPage.css';
import AdBanner from '../components/AdBanner';

const LandingPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="landing-container">
      <header className="landing-header">
        <div className="logo-container">
          <img src="/logo.png" alt="QTI Elite Logo" className="app-logo" />
          <h1>QTI Player & Generator</h1>
        </div>
        <p>The elite platform for rendering and creating assessment content.</p>
      </header>

      <main className="landing-grid">
        <div className="premium-card landing-card" onClick={() => navigate('/render')}>
          <div className="card-icon">📄</div>
          <h2>Render QTI</h2>
          <p>Paste your QTI code and witness it come to life with our high-fidelity renderer.</p>
          <button className="btn-primary">Get Started</button>
        </div>

        <div className="premium-card landing-card" onClick={() => navigate('/generate')}>
          <div className="card-icon">🛠️</div>
          <h2>Generate QTI</h2>
          <p>Easily create interactive assessment items and export them as industry-standard QTI XML.</p>
          <button className="btn-primary" style={{ backgroundColor: '#34a853' }}>Create New</button>
        </div>
      </main>

      {/* ── Landing Page Ad (below hero cards) ── */}
      <div style={{ maxWidth: '960px', margin: '0 auto', padding: '0 1.5rem' }}>
        <AdBanner slot="1111111111" format="horizontal" />
      </div>

      <footer className="landing-footer">
        <div className="footer-content">
          <div className="footer-brand">
            <img src="/logo.png" alt="QTI Elite Logo" className="footer-logo" />
            <h3>QTI Elite</h3>
          </div>
          <div className="footer-address">
            <p>123 Innovation Drive</p>
            <p>Tech Valley, CA 94043</p>
            <p>United States</p>
            <p className="contact-email">contact@qtielite.com</p>
          </div>
        </div>
        {/* ── Footer Ad ── */}
        <AdBanner slot="2222222222" format="horizontal" style={{ marginBottom: '0.5rem' }} />
        <div className="footer-copyright">
          <p>&copy; 2026 QTI Elite. Powered by advanced rendering technology.</p>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
