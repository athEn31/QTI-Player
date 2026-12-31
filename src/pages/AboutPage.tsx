import React from 'react';
import { Link } from 'react-router-dom';
import { usePageMeta } from '../hooks/usePageMeta';
import SiteHeader from '../components/SiteHeader';
import SiteFooter from '../components/SiteFooter';
import SeoHeroGraphic from '../components/SeoHeroGraphic';
import '../styles/pageShell.css';
import './SeoPage.css';

const PRINCIPLES = [
  {
    title: 'Browser-first & private',
    description:
      'Your QTI XML, ZIP packages, HTML snippets, and graphs run locally in the browser. Zero mandatory uploads, zero desktop installs, and instant feedback.',
    icon: (
      <>
        <rect x="4" y="11" width="16" height="10" rx="2" />
        <path d="M8 11V7a4 4 0 0 1 8 0v4" />
      </>
    ),
  },
  {
    title: 'Standards & math accuracy',
    description:
      'From QTI 2.1/2.2/3.0 scoring rules and exact SVG hotspot geometry to implicit curves and region area integration, precision comes before shortcuts.',
    icon: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m8.5 12.5 2.5 2.5 4.5-5" />
      </>
    ),
  },
  {
    title: 'Accessible by default',
    description:
      'Built-in Text-to-Speech, keyboard focus support, high-contrast UI tokens, and a dedicated WCAG 2.2 AA Accessibility Checker help keep assessments inclusive.',
    icon: (
      <>
        <circle cx="12" cy="5" r="2" />
        <path d="M5 9h14M12 9v6l-3 5m3-5 3 5" />
      </>
    ),
  },
  {
    title: 'Fast for everyday authoring',
    description:
      'Snippets, visual builders, print worksheets, and patch-based AI Fix shorten the feedback loop between drafting a question and shipping it to learners.',
    icon: <path d="M13 2 4 14h7l-1 8 10-12h-7l0-8z" />,
  },
];

const AUDIENCES = [
  {
    title: 'Educators & Curriculum Designers',
    description:
      'Build clean assessment items, export printable PDF worksheets with answer keys, and create crisp math diagrams without fighting complicated desktop tools.',
  },
  {
    title: 'EdTech & Assessment Teams',
    description:
      'Debug QTI 2.1, 2.2, and 3.0 XML packages quickly, verify response processing and feedback, and catch WCAG 2.2 AA issues before content goes live.',
  },
  {
    title: 'Developers & LMS Integrators',
    description:
      'Inspect HTML/CSS stimuli side by side, test edge cases like SVG polygon hotspots or MathML rendering, and reuse clean QTI 3.0 XML patterns from the Snippet Library.',
  },
];

const AboutPage: React.FC = () => {
  usePageMeta({
    title: 'About QTI Elite | Browser-Based QTI & Math Assessment Suite',
    description:
      'Learn why QTI Elite was built: a fast, browser-first toolkit for QTI 2.1/2.2/3.0 rendering, visual building, 2D/3D graphing, accessibility checks, and print export.',
    keywords:
      'about QTI Elite, QTI renderer, QTI 3.0 toolkit, online graph plotter, assessment authoring tools, WCAG accessibility',
    canonicalUrl: 'https://qti-player-phi.vercel.app/about',
    ogTitle: 'About QTI Elite',
    ogDescription:
      'Modern, browser-first tools built to make QTI authoring, rendering, math graphing, and accessibility review fast and reliable.',
  });

  return (
    <div className="page-shell">
      <div className="page-shell-inner">
        <SiteHeader />

        <main className="seo-page">
          <section className="seo-hero">
            <div className="seo-hero-copy">
              <h1>Practical tools for modern assessment teams</h1>
              <p className="seo-lead">
                QTI Elite started with a simple frustration: checking a QTI item, sketching a clean math graph, or
                catching an accessibility issue shouldn’t require three slow tools and a desktop install. We combined
                them into one focused, browser-first workspace.
              </p>
              <div className="seo-actions">
                <Link to="/" className="seo-btn-primary">Explore All Tools</Link>
                <Link to="/features" className="seo-btn-secondary">See Features</Link>
              </div>
            </div>
            <SeoHeroGraphic variant="about" />
          </section>

          <section className="seo-section">
            <div className="seo-section-head">
              <h2>What guides the product</h2>
              <p>Simple principles behind every tool and interface decision across QTI Elite.</p>
            </div>
            <div className="seo-grid-2">
              {PRINCIPLES.map((item) => (
                <article key={item.title} className="seo-card">
                  <div className="seo-card-top">
                    <span className="seo-card-icon is-navy">
                      <svg aria-hidden="true" viewBox="0 0 24 24">{item.icon}</svg>
                    </span>
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </article>
              ))}
            </div>
          </section>

          <section className="seo-section">
            <div className="seo-section-head">
              <h2>Who QTI Elite is built for</h2>
              <p>Whether you maintain a handful of quizzes or a large multi-grade item bank.</p>
            </div>
            <div className="seo-grid">
              {AUDIENCES.map((item) => (
                <article key={item.title} className="seo-card">
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </article>
              ))}
            </div>
          </section>

          <section className="seo-section">
            <div className="seo-section-head">
              <h2>Where we are headed</h2>
              <p>
                We are actively expanding the toolkit with XSD schema validation, QTI 2.1 to 3.0 migration,
                IMS manifest inspection, and side-by-side item diffs—while keeping every core tool fast, clean,
                and accessible directly in the browser.
              </p>
            </div>
          </section>

          <section className="seo-cta">
            <div>
              <h2>Try QTI Elite on your next item</h2>
              <p>Open the Renderer, launch Graph Studio, or audit your XML for accessibility in seconds.</p>
            </div>
            <div className="seo-actions">
              <Link to="/tools/graph-studio" className="seo-btn-primary">Open Graph Studio</Link>
              <Link to="/tools/accessibility-checker" className="seo-btn-secondary">Check Accessibility</Link>
            </div>
          </section>
        </main>

        <SiteFooter />
      </div>
    </div>
  );
};

export default AboutPage;
