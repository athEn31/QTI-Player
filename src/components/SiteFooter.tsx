import React from 'react';
import { Link } from 'react-router-dom';

const SiteFooter: React.FC = () => {
  return (
    <footer className="seo-footer">
      <div className="seo-footer-brand">
        <img src="/logo.svg" alt="QTI Elite logo" width={28} height={28} />
        <span>QTI Elite</span>
      </div>
      <nav className="seo-footer-links" aria-label="Footer">
        <Link to="/">All Tools</Link>
        <Link to="/render">Renderer</Link>
        <Link to="/generate">Builder</Link>
        <Link to="/tools/graph-studio">Graph Studio</Link>
        <Link to="/tools/accessibility-checker">Accessibility</Link>
        <Link to="/features">Features</Link>
        <Link to="/how-it-works">How It Works</Link>
        <Link to="/faq">FAQ</Link>
        <Link to="/about">About</Link>
      </nav>
    </footer>
  );
};

export default SiteFooter;
