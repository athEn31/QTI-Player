import React from 'react';
import { Link } from 'react-router-dom';
import './SiteHeader.css';

const SiteHeader: React.FC = () => {
  return (
    <header className="site-header">
      <nav className="landing-nav" aria-label="Primary">
        <div className="nav-brand">
          <img src="/logo.png" alt="QTI Converter & Player logo" className="app-logo" width={48} height={48} />
          <span className="brand-name">QTI Converter & Player</span>
        </div>
        <div className="nav-links">
          <Link to="/how-it-works">How It Works</Link>
          <Link to="/features">Features</Link>
          <Link to="/faq">FAQ</Link>
          <Link to="/about">About</Link>
        </div>
      </nav>
    </header>
  );
};

export default SiteHeader;
