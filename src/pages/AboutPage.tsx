import React from 'react';
import { usePageMeta } from '../hooks/usePageMeta';
import SiteHeader from '../components/SiteHeader';
import '../styles/pageShell.css';
import './SeoPage.css';

const AboutPage: React.FC = () => {
  usePageMeta({
    title: 'About the QTI Converter | Online QTI Generator for Assessment Teams',
    description: 'Learn about the QTI converter and QTI quiz tool built to help teams convert CSV to QTI, validate items, and publish assessments with confidence.',
    keywords: 'QTI converter, convert CSV to QTI, online QTI generator, QTI quiz tool, QTI XML, QTI player',
    canonicalUrl: 'https://qti-player-phi.vercel.app/about',
    ogTitle: 'About the QTI Converter',
    ogDescription: 'A mission driven QTI converter and online QTI generator built for reliable assessment workflows.'
  });

  return (
    <div className="page-shell">
      <SiteHeader />
      <main className="seo-page">
      <h1>About the QTI Converter and QTI Quiz Tool</h1>
      <p>
        QTI Converter & Player was created to solve a common pain point for assessment teams: the gap between
        spreadsheet based authoring and LMS ready QTI XML. Many educators and edtech teams build content in CSV
        or Excel because it is collaborative and easy to review. The problem arrives when those question banks
        must be converted into QTI. Manual conversion is slow, error prone, and difficult to scale. This online
        QTI generator was built to make that conversion repeatable, reliable, and transparent for every team.
      </p>
      <p>
        The mission is simple: help organizations convert CSV to QTI without losing structure, scoring logic, or
        feedback. That requires more than a file exporter. It requires a workflow that validates data, surfaces
        errors early, and allows content teams to preview behavior before publishing. The QTI quiz tool combines
        conversion, validation, and preview in one place so assessment teams can work faster without sacrificing
        quality. The result is a platform that supports both large migrations and ongoing content updates.
      </p>

      <h2>Built for real assessment workflows</h2>
      <h3>From authoring to delivery</h3>
      <p>
        Assessment content typically starts in spreadsheets. Writers draft prompts, reviewers add feedback, and
        coordinators align identifiers and metadata. A QTI converter must respect that workflow, which is why the
        platform emphasizes mapping, templates, and structured output. By keeping the source data intact and
        aligning it to QTI structures, teams can reuse existing authoring processes and still deliver LMS ready
        output. That balance is what makes the online QTI generator practical for daily use.
      </p>
      <p>
        The platform is also designed for multi role teams. Authors focus on content, QA teams validate behavior,
        and LMS administrators import the final files. The QTI quiz tool supports each role by keeping the output
        predictable and the workflow visible. When each step is clear, teams avoid the last minute surprises that
        can derail an assessment launch. That clarity is a core principle behind the product design.
      </p>

      <h2>Why standards matter</h2>
      <h3>Interoperability and longevity</h3>
      <p>
        QTI is a standard because it protects content from vendor lock in. When question banks are encoded in
        a consistent format, they can move between LMS platforms, analytics tools, and item banks. A dependable
        QTI converter helps teams maintain that portability while still moving quickly. The online QTI generator
        uses stable templates and explicit mappings to keep each item aligned with the standard. This protects
        the long term value of your content and reduces the risk of future migrations.
      </p>
      <p>
        Standards also support analytics and reporting. When identifiers, scoring rules, and interactions follow
        consistent patterns, downstream reporting tools can interpret results accurately. This is why the QTI quiz
        tool includes validation and preview. It does not just produce XML; it helps ensure that the structure is
        meaningful and reliable for both delivery and analysis.
      </p>

      <h2>Product principles</h2>
      <h3>Clarity, speed, and quality</h3>
      <p>
        The platform prioritizes clarity so teams can trust the conversion process. Each step, from mapping to
        preview, is designed to reduce ambiguity. Speed matters too, which is why the QTI converter supports
        template reuse and provides instant validation feedback. Finally, quality is non negotiable. The goal is
        to help teams publish assessments that behave as intended and reflect the effort of content creators.
      </p>
      <p>
        These principles are also reflected in the interface design. The workflow is organized, the terminology
        is aligned with assessment standards, and the results are easy to share. When teams can see exactly how
        their data becomes QTI XML, they can improve their question banks without getting lost in technical detail.
        That transparency is what makes the online QTI generator useful for both new users and experienced teams.
      </p>

      <h2>Who this tool serves</h2>
      <h3>Schools, coaching institutes, and edtech companies</h3>
      <p>
        The QTI converter is built for educators who manage assessment content at scale. Schools use it to migrate
        item banks between LMS platforms, coaching institutes use it to distribute standardized practice exams, and
        edtech companies use it to integrate content across products. In each case, the core challenge is the same:
        convert CSV to QTI while keeping items accurate, reusable, and easy to maintain. The QTI quiz tool provides
        the workflow that makes that possible.
      </p>
      <p>
        Regardless of organization size, the needs remain consistent. Teams want a fast online QTI generator, a
        reliable preview experience, and exports that work in the real world. That is why the platform focuses on
        interoperability and testing rather than short term shortcuts. The objective is to reduce manual effort and
        let educators spend more time improving assessment quality.
      </p>

      <h2>Looking ahead</h2>
      <p>
        As assessment programs grow, the need for reliable standards only increases. This QTI converter is intended
        to be a long term partner for teams that care about quality and scale. By keeping conversion, validation,
        and preview in one workflow, the online QTI generator supports continuous improvement. Whether you are
        updating a small quiz or migrating a large bank, the QTI quiz tool provides a dependable path from source
        data to final delivery.
      </p>
      <p>
        If you are exploring how to convert CSV to QTI or looking for a workflow that balances speed and accuracy,
        this platform is designed for you. It combines the reliability of QTI standards with a modern interface so
        teams can build, test, and publish assessments with confidence.
      </p>
      </main>
    </div>
  );
};

export default AboutPage;
