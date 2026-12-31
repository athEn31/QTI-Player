import React from 'react';
import { Link } from 'react-router-dom';
import { usePageMeta } from '../hooks/usePageMeta';
import SiteHeader from '../components/SiteHeader';
import SiteFooter from '../components/SiteFooter';
import SeoHeroGraphic from '../components/SeoHeroGraphic';
import StepGraphic from '../components/StepGraphic';
import '../styles/pageShell.css';
import './SeoPage.css';

const STEPS = [
  {
    num: '1',
    title: 'Bring your QTI item, snippet, or math problem',
    body:
      'Start by pasting QTI 2.1, 2.2, or 3.0 XML or dropping a .zip package into the QTI Renderer. Authoring from scratch? Launch the QTI Builder or grab a tested pattern from the QTI 3.0 Snippet Library.',
    points: [
      'Paste raw XML or upload an IMS .zip archive',
      'Open ready-made templates from the Snippet Library',
      'Use HTML Viewer to refine standalone passages and CSS',
    ],
    to: '/render',
    linkLabel: 'Start in QTI Renderer',
  },
  {
    num: '2',
    title: 'Create accurate 2D & 3D math visuals',
    body:
      'Need graphs or geometry diagrams for STEM questions? Open Graph Studio to plot explicit, implicit, and 3D equations, construct dependent points and intersections, shade bounded regions, and calculate enclosed area dynamically.',
    points: [
      'Supports sliders, tangents, segments, midpoints & loci',
      'Mathematical region shading with quadrant selection',
      'Export crisp SVG or PNG assets for your assessment items',
    ],
    to: '/tools/graph-studio',
    linkLabel: 'Open Graph Studio',
  },
  {
    num: '3',
    title: 'Test scoring, feedback, and accessibility',
    body:
      'Interact with your rendered question as a student would—submit answers, verify response processing and feedback, listen with Text-to-Speech, and run the Accessibility Checker to spot WCAG 2.2 AA gaps.',
    points: [
      'Verify single/multi-select, hottext, order & SVG hotspot geometry',
      'Apply 1-click safe accessibility fixes for common WCAG issues',
      'Use AI Fix when you need fast, targeted XML or graph adjustments',
    ],
    to: '/tools/accessibility-checker',
    linkLabel: 'Run Accessibility Checker',
  },
  {
    num: '4',
    title: 'Export clean XML, SVG/PNG, or print worksheets',
    body:
      'Once everything passes visual and accessibility checks, copy the updated QTI XML for your LMS, download vector SVG/PNG graphs, or format items into printable exam sheets with a separate teacher answer key.',
    points: [
      'Clean QTI XML ready for LMS import and QA pipelines',
      'Print-ready PDF worksheets with crisp MathML and SVG output',
      'Everything stays in your browser—no forced cloud storage',
    ],
    to: '/tools/pdf-worksheet-export',
    linkLabel: 'Try PDF Worksheet Export',
  },
];

const WORKFLOW_CARDS = [
  {
    title: 'Assessment Authors',
    description:
      'Draft new questions in QTI Builder, reuse patterns from the Snippet Library, and verify student interactions instantly.',
  },
  {
    title: 'STEM & Math Writers',
    description:
      'Plot implicit curves, shade exact bounded regions with live area readouts, and drop crisp SVG diagrams into questions.',
  },
  {
    title: 'QA & Accessibility Teams',
    description:
      'Inspect ZIP packages, check keyboard focus, alt text, ARIA labels, and contrast, and catch issues before LMS release.',
  },
];

const HowItWorksPage: React.FC = () => {
  usePageMeta({
    title: 'How It Works | QTI Elite Workflow for QTI & Graph Authoring',
    description:
      'Step-by-step guide to using QTI Elite: load QTI XML or ZIP packages, plot 2D/3D graphs, check WCAG 2.2 AA accessibility, apply AI Fix, and export worksheets.',
    keywords:
      'how QTI renderer works, QTI 3.0 workflow, graph plotter guide, QTI accessibility audit, PDF worksheet export, QTI Elite',
    canonicalUrl: 'https://qti-player-phi.vercel.app/how-it-works',
    ogTitle: 'How QTI Elite Works',
    ogDescription:
      'Move from QTI XML or math equation to verified, accessible, LMS-ready items and printable worksheets in four steps.',
  });

  return (
    <div className="page-shell">
      <div className="page-shell-inner">
        <SiteHeader />

        <main className="seo-page">
          <section className="seo-hero">
            <div className="seo-hero-copy">
              <h1>From QTI XML and equations to LMS-ready assessments</h1>
              <p className="seo-lead">
                Every tool in QTI Elite is built to work together in a simple four-step loop—author or import,
                build crisp math visuals, test behavior &amp; accessibility, and export clean outputs in minutes.
              </p>
              <div className="seo-actions">
                <Link to="/features" className="seo-btn-primary">Explore All Features</Link>
                <Link to="/" className="seo-btn-secondary">Browse All Tools</Link>
              </div>
            </div>
            <SeoHeroGraphic variant="workflow" />
          </section>

          <section className="seo-section">
            <div className="seo-section-head">
              <h2>Four straightforward steps</h2>
              <p>No setup scripts or heavy desktop installs—everything opens directly in your browser.</p>
            </div>
            <div className="seo-steps">
              {STEPS.map((step) => (
                <article key={step.num} className="seo-step">
                  <div className="seo-step-num" aria-hidden="true">{step.num}</div>
                  <div className="seo-step-body">
                    <h3>{step.title}</h3>
                    <p>{step.body}</p>
                    <ul className="seo-list">
                      {step.points.map((pt) => (
                        <li key={pt}>{pt}</li>
                      ))}
                    </ul>
                    <div className="seo-actions">
                      <Link to={step.to} className="seo-btn-secondary">{step.linkLabel} →</Link>
                    </div>
                  </div>
                  <StepGraphic step={step.num as '1' | '2' | '3' | '4'} />
                </article>
              ))}
            </div>
          </section>

          <section className="seo-section">
            <div className="seo-section-head">
              <h2>Who uses this workflow</h2>
              <p>Designed to be fast for solo educators and predictable for larger assessment teams.</p>
            </div>
            <div className="seo-grid">
              {WORKFLOW_CARDS.map((card) => (
                <article key={card.title} className="seo-card">
                  <h3>{card.title}</h3>
                  <p>{card.description}</p>
                </article>
              ))}
            </div>
          </section>

          <section className="seo-cta">
            <div>
              <h2>Start with a live example right now</h2>
              <p>Pick any tool from the hub or open QTI Renderer to inspect your first item.</p>
            </div>
            <div className="seo-actions">
              <Link to="/" className="seo-btn-primary">Browse All Tools</Link>
              <Link to="/faq" className="seo-btn-secondary">Read FAQ</Link>
            </div>
          </section>
        </main>

        <SiteFooter />
      </div>
    </div>
  );
};

export default HowItWorksPage;
