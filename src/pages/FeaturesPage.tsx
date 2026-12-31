import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { usePageMeta } from '../hooks/usePageMeta';
import SiteHeader from '../components/SiteHeader';
import SiteFooter from '../components/SiteFooter';
import SeoHeroGraphic from '../components/SeoHeroGraphic';
import '../styles/pageShell.css';
import './SeoPage.css';

interface FeatureItem {
  title: string;
  badge: string;
  status: 'live' | 'soon';
  description: string;
  points: string[];
  to: string;
  linkLabel: string;
  icon: React.ReactNode;
}

const LIVE_FEATURES: FeatureItem[] = [
  {
    title: 'QTI Renderer & Player',
    badge: 'Live',
    status: 'live',
    description:
      'Preview IMS QTI 2.1, 2.2, and 3.0 XML items and full .zip packages with interactive scoring, feedback, and Text-to-Speech.',
    points: [
      'Choice, inline choice, text entry, order, associate, hottext & SVG hotspot support',
      'Live response processing and outcome feedback',
      'Built-in AI Fix with fast patch updates',
    ],
    to: '/render',
    linkLabel: 'Open QTI Renderer',
    icon: (
      <>
        <rect x="2" y="4" width="20" height="16" rx="3" />
        <path d="m10 9 5 3-5 3z" />
      </>
    ),
  },
  {
    title: '2D & 3D Graph Studio',
    badge: 'Live',
    status: 'live',
    description:
      'An interactive math & geometry workbench for plotting equations, constructing dependent geometry, and exporting crisp diagrams.',
    points: [
      'Explicit, implicit & 3D equations with real-time sliders',
      'Intersections, segments, midpoints, tangents & loci',
      'Dynamic region shading with area calculation & SVG/PNG export',
    ],
    to: '/tools/graph-studio',
    linkLabel: 'Open Graph Studio',
    icon: (
      <>
        <path d="M4 19V5M4 19h16" />
        <path d="M6 15c3-8 6 4 12-8" />
      </>
    ),
  },
  {
    title: 'QTI Builder',
    badge: 'Live',
    status: 'live',
    description:
      'Author assessment items visually without hand-writing boilerplate tags, then export clean QTI XML ready for preview and import.',
    points: [
      'Guided forms for major QTI interaction types',
      'Automatic identifiers, response declarations & scoring',
      'One-click export or handoff to the Renderer',
    ],
    to: '/generate',
    linkLabel: 'Open QTI Builder',
    icon: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <path d="M14 17.5h7M17.5 14v7" />
      </>
    ),
  },
  {
    title: 'QTI Accessibility Checker',
    badge: 'Live',
    status: 'live',
    description:
      'Audit QTI XML against WCAG 2.2 AA guidelines before delivery so every learner gets an accessible, keyboard-friendly assessment.',
    points: [
      'Checks alt text, ARIA labels, focus order & color contrast',
      'Reviews tables, audio transcripts & MathML speech readiness',
      'Includes 1-click safe auto-fixes for common issues',
    ],
    to: '/tools/accessibility-checker',
    linkLabel: 'Check Accessibility',
    icon: (
      <>
        <circle cx="12" cy="5" r="2" />
        <path d="M5 9h14M12 9v6l-3 5m3-5 3 5" />
      </>
    ),
  },
  {
    title: 'QTI 3.0 Snippet Library',
    badge: 'Live',
    status: 'live',
    description:
      'Browse and search ready-to-use QTI 3.0 XML patterns for interactions, scoring rules, feedback blocks, and accessible layouts.',
    points: [
      'Copy clean starter templates for common question styles',
      'Built-in accessible prompt and layout examples',
      'Open any snippet directly inside QTI Renderer',
    ],
    to: '/tools/snippet-library',
    linkLabel: 'Browse Snippets',
    icon: (
      <>
        <path d="M4 6h16M4 12h10M4 18h14" />
        <circle cx="18" cy="12" r="2" />
      </>
    ),
  },
  {
    title: 'Print & PDF Worksheet Export',
    badge: 'Live',
    status: 'live',
    description:
      'Transform QTI items into clean, print-ready exam worksheets with crisp math rendering and separate teacher answer keys.',
    points: [
      'Pagination tuned for paper and PDF export',
      'Optional separate answer key sheet for educators',
      'Sharp MathML & SVG diagram rendering',
    ],
    to: '/tools/pdf-worksheet-export',
    linkLabel: 'Export Worksheet',
    icon: (
      <>
        <path d="M6 3h9l4 4v14H6V3z" />
        <path d="M14 3v5h5M9 13h6M9 17h6" />
      </>
    ),
  },
  {
    title: 'HTML Viewer',
    badge: 'Live',
    status: 'live',
    description:
      'Inspect and tweak HTML & CSS stimulus snippets side by side with adjustable panes and integrated Text-to-Speech playback.',
    points: [
      'Instant live rendering as you edit markup or styles',
      'Resizable split-pane layout for wide or compact screens',
      'Handy for checking passages before embedding in QTI',
    ],
    to: '/html',
    linkLabel: 'Open HTML Viewer',
    icon: <path d="m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16" />,
  },
];

const UPCOMING_FEATURES = [
  {
    title: 'QTI Schema Validator',
    description: 'Validate QTI 2.1, 2.2, and 3.0 XML against official IMS XSD schemas with line-by-line diagnostics.',
    to: '/tools/qti-validator',
  },
  {
    title: 'QTI 2.1 to 3.0 Converter',
    description: 'Migrate legacy QTI 2.x assessment items and ZIP packages to QTI 3.0 kebab-case markup.',
    to: '/tools/qti-converter',
  },
  {
    title: 'IMS Package Inspector',
    description: 'Explore imsmanifest.xml, resource dependencies, and broken asset links inside QTI ZIP files.',
    to: '/tools/ims-package-inspector',
  },
  {
    title: 'QTI Diff & Compare',
    description: 'Compare two versions of a QTI item side by side with XML diffs and answer key change alerts.',
    to: '/tools/qti-diff',
  },
];

const FeaturesPage: React.FC = () => {
  const [selectedTitle, setSelectedTitle] = useState<string | null>(null);
  const selectedTool = LIVE_FEATURES.find((item) => item.title === selectedTitle) ?? null;

  const toggleTool = (title: string) => {
    setSelectedTitle((prev) => (prev === title ? null : title));
  };

  usePageMeta({
    title: 'Features | QTI Elite — QTI Renderer, Graph Studio & Accessibility Tools',
    description:
      'Explore QTI Elite features: QTI 2.1/2.2/3.0 Renderer, QTI Builder, 2D & 3D Graph Studio, WCAG 2.2 AA Accessibility Checker, Snippet Library, PDF Worksheets, and AI Fix.',
    keywords:
      'QTI renderer features, QTI 3.0 player, online graph plotter, QTI builder, QTI accessibility checker, PDF worksheet export, QTI Elite',
    canonicalUrl: 'https://qti-player-phi.vercel.app/features',
    ogTitle: 'QTI Elite Features',
    ogDescription:
      'A unified browser workspace for QTI rendering, visual authoring, 2D/3D graphing, accessibility auditing, and print export.',
  });

  return (
    <div className="page-shell">
      <div className="page-shell-inner">
        <SiteHeader />

        <main className="seo-page">
          <section className="seo-hero">
            <div className="seo-hero-copy">
              <h1>Everything you need for QTI rendering, graphing, and QA</h1>
              <p className="seo-lead">
                QTI Elite brings everyday assessment tools into one fast, browser-based workspace. Preview QTI 2.1,
                2.2, and 3.0 items, plot 2D &amp; 3D math diagrams, audit WCAG 2.2 AA accessibility, and export
                print-ready worksheets—without installing desktop software.
              </p>
              <div className="seo-actions">
                <Link to="/" className="seo-btn-primary">Browse All Tools</Link>
                <Link to="/tools/graph-studio" className="seo-btn-secondary">Try Graph Studio</Link>
              </div>
            </div>
            <SeoHeroGraphic variant="features" />
          </section>

          <section className="seo-stats" aria-label="Platform highlights">
            <div className="seo-stat">
              <strong>7 Live Tools</strong>
              <span>Ready to use immediately in your browser</span>
            </div>
            <div className="seo-stat">
              <strong>QTI 2.1 / 2.2 / 3.0</strong>
              <span>Single XML items and full .zip packages</span>
            </div>
            <div className="seo-stat">
              <strong>100% Client-Side</strong>
              <span>Files stay local unless you run AI Fix</span>
            </div>
            <div className="seo-stat">
              <strong>WCAG 2.2 AA</strong>
              <span>Accessibility auditing with safe auto-fixes</span>
            </div>
          </section>

          <section className="seo-section">
            <div className="seo-section-head">
              <h2>Live tools built for assessment teams</h2>
              <p>Each tool shares the same clean design, keyboard accessibility, and instant feedback loop.</p>
            </div>
            <div className="seo-tools-card">
              <div className="seo-tools-strip" role="list" aria-label="Live tools">
                {LIVE_FEATURES.map((item) => {
                  const isActive = selectedTitle === item.title;
                  return (
                    <button
                      key={item.title}
                      type="button"
                      role="listitem"
                      className={`seo-tool-tile${isActive ? ' is-active' : ''}`}
                      aria-expanded={isActive}
                      onClick={() => toggleTool(item.title)}
                    >
                      <span className="seo-tool-tile-icon">
                        <svg aria-hidden="true" viewBox="0 0 24 24">{item.icon}</svg>
                      </span>
                      <span className="seo-tool-tile-name">{item.title}</span>
                    </button>
                  );
                })}
              </div>

              {selectedTool && (
                <div className="seo-tool-panel">
                  <div className="seo-card-top">
                    <h3>{selectedTool.title}</h3>
                    <span className="seo-pill is-live">{selectedTool.badge}</span>
                  </div>
                  <p>{selectedTool.description}</p>
                  <ul className="seo-list">
                    {selectedTool.points.map((pt) => (
                      <li key={pt}>{pt}</li>
                    ))}
                  </ul>
                  <div className="seo-actions">
                    <Link to={selectedTool.to} className="seo-btn-primary">
                      <span>{selectedTool.linkLabel}</span>
                      <span aria-hidden="true">→</span>
                    </Link>
                    <button
                      type="button"
                      className="seo-btn-secondary"
                      onClick={() => setSelectedTitle(null)}
                    >
                      Close
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>

          <section className="seo-section">
            <div className="seo-section-head">
              <h2>AI Fix assistant</h2>
              <p>Available inside both QTI Renderer and 2D &amp; 3D Graph Studio for fast, targeted edits.</p>
            </div>
            <div className="seo-grid-2">
              <article className="seo-card">
                <h3>Patch-based editing</h3>
                <p>
                  After the first pass, AI Fix focuses on only the changed section of your XML or graph project so
                  follow-up iterations stay lightweight and quick.
                </p>
              </article>
              <article className="seo-card">
                <h3>Free tier &amp; team plans</h3>
                <p>
                  Sign in with email or Google to get 10 free AI Fix requests per day. Higher daily limits are
                  available through Individual and Business team plans when you need heavier authoring volume.
                </p>
              </article>
            </div>
          </section>

          <section className="seo-section">
            <div className="seo-section-head">
              <h2>On the roadmap</h2>
              <p>Planned utilities focused on validation, migration, and package inspection.</p>
            </div>
            <div className="seo-grid">
              {UPCOMING_FEATURES.map((item) => (
                <article key={item.title} className="seo-card">
                  <div className="seo-card-top">
                    <h3>{item.title}</h3>
                    <span className="seo-pill is-soon">Coming Soon</span>
                  </div>
                  <p>{item.description}</p>
                  <Link to={item.to} className="seo-card-link">
                    <span>Preview tool page</span>
                    <span aria-hidden="true">→</span>
                  </Link>
                </article>
              ))}
            </div>
          </section>

          <section className="seo-cta">
            <div>
              <h2>Ready to test your next assessment item?</h2>
              <p>Paste QTI XML, upload a ZIP package, or open a snippet directly in the browser.</p>
            </div>
            <div className="seo-actions">
              <Link to="/how-it-works" className="seo-btn-primary">See How It Works</Link>
              <Link to="/faq" className="seo-btn-secondary">Read FAQ</Link>
            </div>
          </section>
        </main>

        <SiteFooter />
      </div>
    </div>
  );
};

export default FeaturesPage;
