import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import './SiteHeader.css';

const SiteHeader: React.FC = () => {
  return (
    <header className="site-header">
      <nav className="landing-nav" aria-label="Primary">
        <Link to="/" className="nav-brand">
          <img src="/logo.svg" alt="QTI Elite logo" className="app-logo" width={38} height={38} />
          <span className="brand-name">QTI Elite</span>
        </Link>
        <div className="nav-links">
          <NavLink to="/features" className={({ isActive }) => (isActive ? 'is-active' : '')}>
            Features
          </NavLink>
          <NavLink to="/how-it-works" className={({ isActive }) => (isActive ? 'is-active' : '')}>
            How It Works
          </NavLink>
          <NavLink to="/faq" className={({ isActive }) => (isActive ? 'is-active' : '')}>
            FAQ
          </NavLink>
          <NavLink to="/about" className={({ isActive }) => (isActive ? 'is-active' : '')}>
            About
          </NavLink>
        </div>
      </nav>
    </header>
  );
};

export default SiteHeader;
