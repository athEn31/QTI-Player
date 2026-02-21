import React from 'react';
import { usePageMeta } from '../hooks/usePageMeta';
import SiteHeader from '../components/SiteHeader';
import '../styles/pageShell.css';
import './SeoPage.css';

const FeaturesPage: React.FC = () => {
  usePageMeta({
    title: 'QTI Converter Features | CSV to QTI and Online QTI Generator',
    description: 'Explore the QTI converter features that help teams convert CSV to QTI, generate JSON, and validate items with an online QTI generator and player.',
    keywords: 'QTI converter, convert CSV to QTI, online QTI generator, QTI quiz tool, QTI player, QTI XML',
    canonicalUrl: 'https://qti-player-phi.vercel.app/features',
    ogTitle: 'QTI Converter Features',
    ogDescription: 'A complete QTI converter and online QTI generator with validation, preview, and export workflows.'
  });

  return (
    <div className="page-shell">
      <SiteHeader />
      <main className="seo-page">
      <h1>QTI Converter Features Built for Modern Assessment Teams</h1>
      <p>
        QTI Converter & Player is a QTI converter built for assessment teams who need reliable, repeatable exports.
        Instead of hand editing XML, you can convert CSV to QTI and JSON while keeping prompts, choices, scoring,
        and feedback consistent across items. The interface is tuned for curriculum designers, question writers,
        and LMS administrators who care about quality and speed, and it pairs an online QTI generator with a fast
        QTI player for immediate review.
      </p>
      <p>
        The platform bridges spreadsheets and standards so a single question bank can travel between tools.
        You can assemble item banks from Google Sheets, Excel, or CSV, then export to QTI XML or structured JSON
        that matches your internal workflows. Every feature focuses on reducing manual cleanup, supporting
        common assessment formats, and keeping items consistent so your QTI quiz tool output is easy to reuse.
      </p>

      <h2>Conversion and authoring features</h2>
      <h3>Spreadsheet first mapping</h3>
      <p>
        Map columns to QTI fields in a way that feels natural for authors. Prompts, choices, correct answers,
        feedback, and identifiers can be aligned to clear headers, making it easy to convert CSV to QTI without
        touching raw XML. The mapping flow supports common question styles such as multiple choice, true or false,
        and short answer, and it keeps the resulting structure predictable for QA and LMS teams.
      </p>
      <p>
        The converter keeps track of identifiers and scoring rules so each item has a clean response declaration.
        This means your output is ready for an online QTI generator preview without extra cleanup. Teams can also
        reuse templates to keep every export aligned to organizational standards, which is critical when you are
        migrating thousands of questions or coordinating multiple authors.
      </p>
      <h3>QTI player and validator</h3>
      <p>
        Every exported item can be rendered in the built in QTI player so you can check behavior before you publish.
        The validator highlights missing identifiers, malformed interactions, or inconsistent scoring rules so you
        can fix issues quickly. This immediate feedback loop turns your QTI converter into a quality gate, not just
        a file generator.
      </p>

      <h2>Publishing and LMS readiness</h2>
      <h3>Standards alignment</h3>
      <p>
        The output format follows QTI conventions so LMS platforms can ingest the content with minimal friction.
        A consistent structure also helps reporting tools, item banks, and analytics pipelines parse your data.
        Whether you are exporting for an internal system or a third party LMS, the QTI quiz tool workflow keeps
        the files clean and predictable so integrations do not break when you scale.
      </p>
      <h3>Exports and analytics</h3>
      <p>
        Export QTI XML for interoperability and JSON for internal tooling. That dual output makes it easier to
        feed analytics dashboards, import pipelines, or review tools while still delivering the official QTI file.
        By pairing XML and JSON in one online QTI generator, the platform avoids the duplication that slows down
        analytics and content review cycles.
      </p>

      <h2>Workflow advantages</h2>
      <h3>Speed for teams</h3>
      <p>
        Conversion is only the first step. The workflow includes validation, preview, and export so teams do not
        need to jump between multiple tools. That end to end flow is why teams use this QTI converter to ship
        assessment content faster and keep stakeholders aligned. You can move from spreadsheet to LMS ready QTI
        in minutes rather than days.
      </p>
      <h3>Quality assurance</h3>
      <p>
        Validation and preview reduce surprises for instructors and learners. When scoring rules and identifiers
        are checked early, teams avoid import failures and inconsistent student results. The QTI player lets you
        test interactions and confirm feedback, which turns the converter into a reliable QA checkpoint for every
        item bank.
      </p>

      <h2>Built for growth</h2>
      <p>
        The platform is designed for programs that grow. Whether you are a single school building a quiz set or an
        edtech company managing tens of thousands of items, the QTI converter, online QTI generator, and QTI quiz tool
        features scale with you. With clear exports, validation, and preview, the workflow stays stable as your team,
        content volume, and integrations expand.
      </p>
      </main>
    </div>
  );
};

export default FeaturesPage;
