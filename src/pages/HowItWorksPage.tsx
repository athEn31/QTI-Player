import React from 'react';
import { usePageMeta } from '../hooks/usePageMeta';
import SiteHeader from '../components/SiteHeader';
import '../styles/pageShell.css';
import './SeoPage.css';

const HowItWorksPage: React.FC = () => {
  usePageMeta({
    title: 'How It Works | Convert CSV to QTI with an Online QTI Generator',
    description: 'See how the QTI converter works from spreadsheet mapping to QTI XML export, validation, and preview in the QTI quiz tool.',
    keywords: 'QTI converter, convert CSV to QTI, online QTI generator, QTI quiz tool, QTI XML, QTI player',
    canonicalUrl: 'https://qti-player-phi.vercel.app/how-it-works',
    ogTitle: 'How It Works | QTI Converter Workflow',
    ogDescription: 'A step by step guide to converting CSV or Excel into QTI XML using the online QTI generator and QTI player.'
  });

  return (
    <div className="page-shell">
      <SiteHeader />
      <main className="seo-page">
      <h1>How the QTI Converter Works from Spreadsheet to LMS Ready QTI</h1>
      <p>
        A strong QTI converter should do more than export files. It should guide assessment teams through a
        consistent workflow that starts with familiar data sources and ends with verified QTI output. This
        online QTI generator was designed to make the path from spreadsheet to LMS ready QTI repeatable,
        transparent, and fast. Whether you are a district team migrating item banks or an edtech company
        producing new assessments, the same flow applies: prepare your source data, map it to QTI structures,
        validate the results, and preview the item behavior before you publish.
      </p>
      <p>
        The process begins in the tools your writers already use. Most question banks live in CSV, Excel, or
        Google Sheets. These formats are simple to share, review, and revise. The QTI converter accepts those
        formats and keeps each row aligned to a single item, so you can convert CSV to QTI without hand editing
        XML. That alignment is critical when your content includes scoring rules, identifiers, and feedback.
        It keeps the metadata intact and makes the resulting QTI file predictable for LMS import workflows.
      </p>

      <h2>Step 1: Prepare and map your question bank</h2>
      <h3>Standardize columns before upload</h3>
      <p>
        The first step in any online QTI generator workflow is to standardize the columns in your spreadsheet.
        Typical columns include prompt text, answer choices, correct answer, feedback, and optional metadata
        like difficulty or learning objectives. The QTI quiz tool maps each column to the correct XML element,
        and it uses that mapping to build consistent response declarations. If you use multiple templates for
        different question types, you can still keep a single schema by reserving columns for each interaction.
      </p>
      <p>
        Once the mapping is set, the QTI converter can reuse it across item banks. That makes repeat imports
        faster and safer, especially when you are converting large banks over multiple weeks. The mapping step
        is also where content teams agree on naming conventions and identifiers, which are critical for scoring
        and reporting. A stable naming convention reduces LMS import errors and protects analytics downstream.
      </p>

      <h2>Step 2: Generate QTI XML and structured JSON</h2>
      <h3>Build QTI output with predictable structures</h3>
      <p>
        After mapping, the converter generates both QTI XML and structured JSON. The QTI XML is the canonical
        package for LMS platforms, while JSON supports internal tooling, analytics, or custom review workflows.
        This dual output is a core benefit of the QTI converter because teams rarely rely on a single system.
        With one pass, you can convert CSV to QTI and produce a JSON mirror that is easy to parse and validate.
      </p>
      <p>
        The online QTI generator uses consistent templates for each interaction. Multiple choice, inline choice,
        text entry, and ordering all follow a stable structure so your files are predictable at scale. When you
        build thousands of items, predictability is more valuable than novelty. It reduces manual cleanup and
        makes it easier for downstream teams to trust the output without rechecking every item by hand.
      </p>

      <h2>Step 3: Validate and preview items</h2>
      <h3>Use the QTI player for fast feedback</h3>
      <p>
        A QTI converter is only as good as its quality checks. The QTI quiz tool includes validation and a live
        preview so you can see how an item behaves. Validation checks identifiers, interaction requirements,
        and scoring rules, and it highlights issues before you publish. This is where teams catch subtle mistakes
        like missing correct responses or duplicate identifiers that can break LMS imports.
      </p>
      <p>
        The QTI player renders your generated items so you can verify layout, interaction flow, and feedback.
        The preview step is essential when you are converting CSV to QTI at scale because it lets you spot
        formatting issues early. It also ensures that QTI XML and JSON versions behave the same way, which is
        important when the JSON version feeds internal QA tools or analytics dashboards.
      </p>

      <h2>Step 4: Export and publish with confidence</h2>
      <h3>Deliver to LMS and internal systems</h3>
      <p>
        Once items pass validation and preview, the final step is export. The QTI converter outputs a clean file
        that can be imported into LMS platforms with minimal adjustment. At the same time, the JSON output can
        be pushed to internal services or stored as a backup for auditing and future migrations. This is a core
        advantage of using an online QTI generator instead of custom scripts: it provides repeatable exports and
        protects the integrity of each item bank.
      </p>
      <p>
        In real workflows, a QTI quiz tool is part of a broader content lifecycle. Writers draft in spreadsheets,
        reviewers verify pedagogy, and admins ensure technical compliance. The converter helps each team by making
        the conversion process transparent and testable. When the steps are consistent, content teams spend less
        time on technical fixes and more time improving the quality of assessment items.
      </p>

      <h2>Why this workflow matters</h2>
      <p>
        Converting content is often treated as a one time migration task, but most organizations need ongoing
        updates. When you adopt a structured QTI converter workflow, you can keep publishing new items without
        rebuilding processes each semester. This is why the online QTI generator focuses on mapping, validation,
        and preview as first class steps. It is not just about getting an output file, it is about building a
        reliable pipeline for every future item bank.
      </p>
      <p>
        If you need to convert CSV to QTI or maintain consistent output for multiple LMS platforms, the steps
        on this page describe a proven path. Use the QTI converter to map your content, generate clean QTI XML,
        validate the results, and preview items before export. With that workflow in place, the QTI quiz tool
        becomes a dependable asset for curriculum teams, assessment vendors, and edtech organizations.
      </p>
      </main>
    </div>
  );
};

export default HowItWorksPage;
