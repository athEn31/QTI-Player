import React from 'react';
import { Link } from 'react-router-dom';
import './SiteHeader.css';

const SiteHeader: React.FC = () => {
  return (
    <header className="site-header">
      <nav className="landing-nav" aria-label="Primary">
        <div className="nav-brand">
          <img src="/logo.svg" alt="QTI Elite logo" className="app-logo" width={40} height={40} />
          <span className="brand-name">QTIElite</span>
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
