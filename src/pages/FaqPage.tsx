import React from 'react';
import { Link } from 'react-router-dom';
import { usePageMeta } from '../hooks/usePageMeta';
import SiteHeader from '../components/SiteHeader';
import SiteFooter from '../components/SiteFooter';
import SeoHeroGraphic from '../components/SeoHeroGraphic';
import '../styles/pageShell.css';
import './SeoPage.css';

interface FaqItem {
  q: string;
  a: React.ReactNode;
}

interface FaqGroup {
  title: string;
  subtitle: string;
  items: FaqItem[];
}

const FAQ_GROUPS: FaqGroup[] = [
  {
    title: 'QTI Renderer & Standards',
    subtitle: 'Supported versions, packages, and interactive question types.',
    items: [
      {
        q: 'Which QTI versions does QTI Elite support?',
        a: (
          <p>
            The <Link to="/render">QTI Renderer</Link> supports QTI 2.1, 2.2, and 3.0 XML items as well as full{' '}
            <code>.zip</code> content packages, including response processing, outcome feedback, MathML, SVG
            graphics, and Text-to-Speech (TTS).
          </p>
        ),
      },
      {
        q: 'Which interaction types can I preview and build?',
        a: (
          <p>
            You can preview choice, inline choice, text entry, extended text, match, associate, gap match, order,
            hottext, slider, media, and SVG/image hotspot interactions. For hotspot items, QTI Elite overlays
            transparent SVG geometry (<code>rect</code>, <code>circle</code>, <code>ellipse</code>,{' '}
            <code>poly</code>) aligned directly to the image coordinates.
          </p>
        ),
      },
      {
        q: 'Are my QTI files or ZIP packages uploaded to a server?',
        a: (
          <p>
            No. Rendering, QTI building, graphing, accessibility checks, HTML previewing, and worksheet export all
            run locally inside your browser. A network request is only made when you sign in and explicitly trigger{' '}
            <strong>AI Fix</strong>.
          </p>
        ),
      },
    ],
  },
  {
    title: '2D & 3D Graph Studio',
    subtitle: 'Plotting equations, dynamic constructions, shading, and exports.',
    items: [
      {
        q: 'What can I plot and construct in Graph Studio?',
        a: (
          <p>
            <Link to="/tools/graph-studio">2D &amp; 3D Graph Studio</Link> handles explicit functions, implicit
            equations, 3D surfaces, interactive sliders, dependent points (such as <code>(a, f(a))</code>),
            intersections, segments, midpoints, tangents, loci, and dynamic region shading with area calculation.
          </p>
        ),
      },
      {
        q: 'How does shaded region selection work?',
        a: (
          <p>
            Activate the Shade Region tool, hover over an enclosed area formed by curves, lines, or conics, and
            click to construct a dynamic region linked to its parent equations. You can also filter shading by
            quadrant and export the result as crisp SVG or PNG.
          </p>
        ),
      },
      {
        q: 'How do I enter roots or math expressions like square roots?',
        a: (
          <p>
            You can type standard math syntax such as <code>sqrt(x^2 - 9)</code>, powers with <code>^</code>,
            trig functions, and implicit equations like <code>x^2 + y^2 = 9</code>. For polygons and multi-point
            inputs, use semicolons between coordinate pairs: <code>a,b; c,d; e,f</code>.
          </p>
        ),
      },
    ],
  },
  {
    title: 'Accessibility, Snippets & Print Export',
    subtitle: 'Auditing quality, reusing templates, and producing printable sheets.',
    items: [
      {
        q: 'What does the QTI Accessibility Checker audit?',
        a: (
          <p>
            The <Link to="/tools/accessibility-checker">Accessibility Checker</Link> audits QTI XML against WCAG
            2.2 AA rules—covering image alt text, ARIA labels, keyboard focus indicators, color contrast, table
            structure, audio accessibility, and MathML speech—and offers 1-click safe auto-fixes.
          </p>
        ),
      },
      {
        q: 'Can I print QTI items or export a PDF worksheet?',
        a: (
          <p>
            Yes. Open <Link to="/tools/pdf-worksheet-export">Print &amp; PDF Worksheet Export</Link> to lay out
            QTI items with clean pagination, crisp MathML and SVG diagrams, and an optional separate teacher answer
            key.
          </p>
        ),
      },
      {
        q: 'Where can I find starter QTI 3.0 XML examples?',
        a: (
          <p>
            Visit the <Link to="/tools/snippet-library">QTI 3.0 Snippet Library</Link> to search reusable XML
            templates for interactions, scoring, feedback, and accessible layouts, then open any snippet directly
            in the Renderer with one click.
          </p>
        ),
      },
    ],
  },
  {
    title: 'AI Fix & Account Limits',
    subtitle: 'How AI-assisted fixes work and what is included for free.',
    items: [
      {
        q: 'Is QTI Elite free to use?',
        a: (
          <p>
            Yes—all core tools (Renderer, Builder, Graph Studio, HTML Viewer, Snippet Library, Accessibility
            Checker, and Worksheet Export) are free to use with no account required. Signing in with email or
            Google is only required if you use AI Fix, which includes 10 free requests per day.
          </p>
        ),
      },
      {
        q: 'How does AI Fix stay fast on follow-up edits?',
        a: (
          <p>
            AI Fix works in both QTI Renderer and Graph Studio. On subsequent requests for the same item, it uses
            patch-based updates instead of regenerating everything from scratch, keeping edits quick and focused.
          </p>
        ),
      },
      {
        q: 'What if I need more than 10 AI Fix requests per day?',
        a: (
          <p>
            Once you reach the daily free limit, an upgrade popup lets you choose between Individual and Business
            team plans scaled for higher daily request volumes.
          </p>
        ),
      },
    ],
  },
];

const FaqPage: React.FC = () => {
  usePageMeta({
    title: 'FAQ | QTI Elite — QTI Renderer, Graph Studio & Accessibility Help',
    description:
      'Answers to common questions about QTI Elite: supported QTI versions, SVG hotspots, 2D/3D Graph Studio, WCAG 2.2 AA Accessibility Checker, AI Fix, and privacy.',
    keywords:
      'QTI renderer FAQ, QTI 3.0 help, graph plotter FAQ, QTI accessibility checker, AI Fix limits, QTI Elite',
    canonicalUrl: 'https://qti-player-phi.vercel.app/faq',
    ogTitle: 'QTI Elite FAQ',
    ogDescription:
      'Everything you need to know about rendering QTI items, plotting graphs, checking accessibility, and exporting worksheets.',
  });

  return (
    <div className="page-shell">
      <div className="page-shell-inner">
        <SiteHeader />

        <main className="seo-page">
          <section className="seo-hero">
            <div className="seo-hero-copy">
              <h1>Frequently asked questions</h1>
              <p className="seo-lead">
                Quick answers about QTI version support, 2D &amp; 3D Graph Studio, WCAG 2.2 AA accessibility checks,
                browser privacy, and AI Fix limits.
              </p>
              <div className="seo-actions">
                <Link to="/how-it-works" className="seo-btn-primary">How It Works</Link>
                <Link to="/" className="seo-btn-secondary">Browse All Tools</Link>
              </div>
            </div>
            <SeoHeroGraphic variant="faq" />
          </section>

          {FAQ_GROUPS.map((group) => (
            <section key={group.title} className="seo-section">
              <div className="seo-section-head">
                <h2>{group.title}</h2>
                <p>{group.subtitle}</p>
              </div>
              <div className="seo-faq-list">
                {group.items.map((item) => (
                  <details key={item.q} className="seo-faq-item">
                    <summary>
                      <span>{item.q}</span>
                      <svg className="seo-faq-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                    </summary>
                    <div className="seo-faq-answer">{item.a}</div>
                  </details>
                ))}
              </div>
            </section>
          ))}

          <section className="seo-cta">
            <div>
              <h2>Still have a question or found a bug?</h2>
              <p>Jump straight into any tool and use the in-app feedback prompt to tell us what to improve.</p>
            </div>
            <div className="seo-actions">
              <Link to="/" className="seo-btn-primary">Back to Tool Hub</Link>
              <Link to="/about" className="seo-btn-secondary">About QTI Elite</Link>
            </div>
          </section>
        </main>

        <SiteFooter />
      </div>
    </div>
  );
};

export default FaqPage;
