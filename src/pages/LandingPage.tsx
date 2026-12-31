import { useState } from 'react';
import { Link } from 'react-router-dom';
import { TOOLS, type ToolDef } from '../data/tools';
import { usePageMeta } from '../hooks/usePageMeta';
import './LandingPage.css';

const CATEGORIES: ('All' | ToolDef['category'])[] = [
  'All',
  'Core',
  'Authoring',
  'Validation',
  'Media & Accessibility',
  'Packaging & Export',
];

function ToolIcon({ slug }: { slug: string }) {
  switch (slug) {
    case 'render':
      return <><rect x="2" y="4" width="20" height="16" rx="3" /><path d="m10 9 5 3-5 3z" /></>;
    case 'generate':
      return <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><path d="M14 17.5h7M17.5 14v7" /></>;
    case 'html':
      return <path d="m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16" />;
    case 'qti-validator':
      return <><path d="M9 12l2 2 4-4" /><path d="M12 3l8 4v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V7l8-4z" /></>;
    case 'qti-converter':
      return <><path d="M4 7h11l-3-3m3 3-3 3" /><path d="M20 17H9l3-3m-3 3 3 3" /></>;
    case 'ims-package-inspector':
      return <><path d="M3 7l9-4 9 4-9 4-9-4z" /><path d="M3 7v10l9 4 9-4V7" /><path d="M12 11v10" /></>;
    case 'response-processing-tester':
      return <><path d="M4 6h16M4 12h10M4 18h7" /><circle cx="17" cy="15" r="3" /><path d="M19.5 17.5 21 19" /></>;
    case 'rubric-feedback-editor':
      return <><path d="M4 5h16v11H7l-3 3V5z" /><path d="M8 9h8M8 12h5" /></>;
    case 'test-sequencer':
      return <><rect x="3" y="4" width="6" height="5" rx="1" /><rect x="15" y="4" width="6" height="5" rx="1" /><rect x="9" y="15" width="6" height="5" rx="1" /><path d="M9 6.5h6M12 9v6" /></>;
    case 'ssml-studio':
      return <><path d="M4 10v4h4l5 4V6l-5 4H4z" /><path d="M17 8a5 5 0 0 1 0 8M19.5 5.5a8.5 8.5 0 0 1 0 13" /></>;
    case 'mathml-converter':
      return <><path d="M4 19h5l3-14h8" /><path d="M14 11l5 6m0-6-5 6" /></>;
    case 'svg-sanitizer':
      return <><circle cx="12" cy="12" r="9" /><path d="M8 12l3 3 5-6" /></>;
    case 'accessibility-checker':
      return <><circle cx="12" cy="5" r="2" /><path d="M5 9h14M12 9v6l-3 5m3-5 3 5" /></>;
    case 'qti-diff':
      return <><rect x="3" y="4" width="8" height="16" rx="1.5" /><rect x="13" y="4" width="8" height="16" rx="1.5" /><path d="M6 9h2M6 13h2M16 9h2M16 13h2" /></>;
    case 'bulk-zip-packager':
      return <><path d="M4 4h16v16H4z" /><path d="M10 4v16M10 8h2m-2 4h2m-2 4h2" /></>;
    case 'score-mapper':
      return <><path d="M4 19V5M4 19h16" /><path d="M7 15l4-4 3 2 5-6" /></>;
    case 'template-simulator':
      return <><rect x="4" y="4" width="16" height="16" rx="3" /><circle cx="9" cy="9" r="1" /><circle cx="15" cy="9" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="9" cy="15" r="1" /><circle cx="15" cy="15" r="1" /></>;
    case 'stimulus-linker':
      return <><path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.5 1.5" /><path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1.5-1.5" /></>;
    case 'qti-to-json':
      return <><path d="M8 4c-2 0-2 2-2 4v2c0 1-1 2-2 2 1 0 2 1 2 2v2c0 2 0 4 2 4" /><path d="M16 4c2 0 2 2 2 4v2c0 1 1 2 2 2-1 0-2 1-2 2v2c0 2 0 4-2 4" /></>;
    case 'item-bank-tagger':
      return <><path d="M3 12l8.5-8.5H19v7.5L10.5 19.5 3 12z" /><circle cx="15" cy="8" r="1.2" /></>;
    case 'media-optimizer':
      return <><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="8.5" cy="10" r="1.5" /><path d="M21 16l-5-5-4 4-3-3-6 5" /></>;
    case 'pdf-worksheet-export':
      return <><path d="M6 3h9l4 4v14H6V3z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></>;
    case 'lms-compatibility':
      return <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></>;
    default:
      return <><path d="M4 6h16M4 12h16M4 18h10" /></>;
  }
}

function CategoryIcon({ cat }: { cat: 'All' | ToolDef['category'] }) {
  switch (cat) {
    case 'All':
      return <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>;
    case 'Core':
      return <><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></>;
    case 'Authoring':
      return <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></>;
    case 'Validation':
      return <><path d="M9 12l2 2 4-4" /><path d="M12 3l8 4v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V7l8-4z" /></>;
    case 'Media & Accessibility':
      return <><path d="M4 10v4h4l5 4V6l-5 4H4z" /><path d="M17 8a5 5 0 0 1 0 8" /></>;
    case 'Packaging & Export':
      return <><path d="M3 7l9-4 9 4-9 4-9-4z" /><path d="M3 7v10l9 4 9-4V7" /><path d="M12 11v10" /></>;
  }
}

export default function LandingPage() {
  const [category, setCategory] = useState<'All' | ToolDef['category']>('All');

  usePageMeta({
    title: 'QTI Elite | Online QTI Renderer, QTI 3.0 Player & QTI Builder',
    description: 'Free online QTI Renderer and QTI 3.0 / 2.1 XML player. Preview QTI items and ZIP packages, test response processing, build QTI questions, and inspect HTML with TTS.',
    canonicalUrl: 'https://qti-player-phi.vercel.app/',
    keywords: 'QTI renderer, online QTI player, QTI 3.0 viewer, QTI 2.1 renderer, QTI XML preview, QTI builder, HTML viewer',
  });

  const visibleTools = category === 'All' ? TOOLS : TOOLS.filter(t => t.category === category);

  return (
    <main className="tool-home">
      <div className="tool-home-shell">
        <header className="tool-home-header">
          <div className="tool-home-brand">
            <img src="/logo.svg" alt="QTI Elite logo" className="tool-home-logo" width={44} height={44} />
            <div>
              <h1>QTI Elite</h1>
              <p>Everyday tools for QTI rendering, authoring, validation, and packaging.</p>
            </div>
          </div>
          <aside className="tool-filters" role="tablist" aria-label="Tool categories">
            {CATEGORIES.map(cat => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={category === cat}
                aria-label={cat}
                title={cat}
                data-label={cat}
                className={category === cat ? 'is-active' : ''}
                onClick={() => setCategory(cat)}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <CategoryIcon cat={cat} />
                </svg>
              </button>
            ))}
          </aside>
        </header>

        <nav className="tool-grid" aria-label="Tools">
          {visibleTools.map(tool => (
            <Link
              key={tool.slug}
              to={tool.path}
              className={`tool-card${tool.status === 'live' ? ' is-live' : ''}`}
            >
              <div className="tool-card-top">
                <span className="tool-icon">
                  <svg aria-hidden="true" viewBox="0 0 24 24">
                    <ToolIcon slug={tool.slug} />
                  </svg>
                </span>
                <span className={`tool-badge${tool.status === 'live' ? ' is-live' : ''}`}>
                  {tool.status === 'live' ? 'Live' : 'Coming Soon'}
                </span>
              </div>

              <div className="tool-card-body">
                <h2>{tool.name}</h2>
                <p>{tool.description}</p>
              </div>

              <div className="tool-card-foot">
                <span className="tool-cat">{tool.category}</span>
                <svg className="tool-arrow" aria-hidden="true" viewBox="0 0 24 24">
                  <path d="M5 12h14m-6-6 6 6-6 6" />
                </svg>
              </div>
            </Link>
          ))}
        </nav>

        <section className="tool-seo-guide" aria-label="About QTI Elite">
          <div className="tool-seo-grid">
            <article>
              <h2>Online QTI Renderer &amp; QTI 3.0 Player</h2>
              <p>
                Preview IMS QTI 2.1, 2.2, and 3.0 assessment items and <code>.zip</code> content packages
                directly in your browser. Supports choice, inline choice, text entry, extended text, match,
                gap match, order, hottext, slider, and media interactions with full response processing,
                MathML, SVG graphics, and built-in Text-to-Speech (TTS).
              </p>
            </article>
            <article>
              <h2>Built for Assessment Authors &amp; Developers</h2>
              <p>
                Whether you are debugging QTI XML scoring rules, inspecting stimulus passages, building new
                items in the <Link to="/generate">QTI Builder</Link>, or testing HTML &amp; CSS snippets in the{' '}
                <Link to="/html">HTML Viewer</Link>, everything runs 100% locally in your browser with zero
                server uploads.
              </p>
            </article>
          </div>
          <div className="tool-seo-links">
            <Link to="/render">QTI Renderer</Link>
            <Link to="/generate">QTI Builder</Link>
            <Link to="/html">HTML Viewer</Link>
            <Link to="/features">Features</Link>
            <Link to="/how-it-works">How It Works</Link>
            <Link to="/faq">FAQ</Link>
            <Link to="/about">About</Link>
          </div>
        </section>

        <footer className="tool-home-footer">
          <div className="tool-home-footer-brand">
            <img src="/logo.svg" alt="QTI Elite logo" width={28} height={28} />
            <span>QTI Elite</span>
          </div>
          <small>Client-side QTI 2.1, 2.2 &amp; 3.0 Renderer, Builder &amp; HTML Viewer</small>
        </footer>
      </div>
    </main>
  );
}
