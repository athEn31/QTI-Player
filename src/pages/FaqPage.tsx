import React from 'react';
import { usePageMeta } from '../hooks/usePageMeta';
import SiteHeader from '../components/SiteHeader';
import '../styles/pageShell.css';
import './SeoPage.css';

const FaqPage: React.FC = () => {
  usePageMeta({
    title: 'QTI Converter FAQ | Convert CSV to QTI and Use the QTI Quiz Tool',
    description: 'Answers to common questions about the QTI converter, online QTI generator, QTI player, and how to convert CSV to QTI.' ,
    keywords: 'QTI converter, convert CSV to QTI, online QTI generator, QTI quiz tool, QTI XML, QTI player',
    canonicalUrl: 'https://qti-player-phi.vercel.app/faq',
    ogTitle: 'QTI Converter FAQ',
    ogDescription: 'Find answers about QTI conversion, validation, and the online QTI generator workflow.'
  });

  return (
    <div className="page-shell">
      <SiteHeader />
      <main className="seo-page">
      <h1>QTI Converter FAQ for Educators and Assessment Teams</h1>
      <p>
        This FAQ covers the most common questions about the QTI converter, the online QTI generator workflow,
        and the QTI quiz tool used for preview and validation. If you are evaluating how to convert CSV to QTI
        or deciding whether a QTI player can handle your content, these answers will help you plan a smooth
        migration. Each response is written for curriculum leaders, assessment authors, and LMS administrators
        who need dependable output and consistent item behavior.
      </p>

      <h2>QTI basics</h2>
      <h3>What is QTI and why does it matter?</h3>
      <p>
        QTI stands for Question and Test Interoperability, a global standard for exchanging assessment items
        between platforms. If your organization uses multiple tools, a QTI converter helps you move content
        without rewriting every question. QTI preserves scoring logic, feedback, and interaction structure so
        your quizzes behave consistently across LMS systems. That consistency is why teams rely on QTI when
        scaling assessment programs or migrating item banks.
      </p>
      <h3>Who typically uses a QTI converter?</h3>
      <p>
        Schools, coaching institutes, universities, and edtech companies use a QTI converter to standardize
        their content workflows. In many cases, authors build question banks in spreadsheets, while LMS teams
        need QTI XML for import. The QTI quiz tool bridges that gap by making conversion, validation, and preview
        part of a single workflow. This keeps authors focused on content while administrators focus on delivery.
      </p>

      <h2>Data preparation</h2>
      <h3>Can I convert CSV to QTI directly?</h3>
      <p>
        Yes. The online QTI generator accepts CSV and maps columns to QTI fields. As long as your spreadsheet
        includes prompts, choices, and correct answers, the QTI converter can build QTI XML automatically. You
        can also include feedback, identifiers, and metadata for better reporting. This direct path is the most
        common workflow because it minimizes manual XML editing and speeds up production.
      </p>
      <h3>Does the converter support Excel and Google Sheets?</h3>
      <p>
        Excel and Google Sheets exports can be saved as CSV and then uploaded into the QTI converter. Many teams
        maintain their question banks in shared spreadsheets to simplify collaboration. Once exported, the online
        QTI generator treats the data the same way as a native CSV and applies the same mapping rules. This makes
        the conversion process consistent regardless of your authoring tool.
      </p>

      <h2>Output and compatibility</h2>
      <h3>What files does the QTI converter generate?</h3>
      <p>
        The converter outputs QTI XML for LMS interoperability and structured JSON for internal workflows. The
        QTI XML is the standard that LMS platforms expect, while JSON is ideal for analytics, dashboards, or
        custom review tools. This dual output is a key advantage of an online QTI generator because it supports
        both external delivery and internal quality assurance at the same time.
      </p>
      <h3>Will the QTI quiz tool work with my LMS?</h3>
      <p>
        Most LMS platforms support QTI import, but exact requirements can vary. The QTI converter aims to follow
        common QTI conventions, with clear identifiers, response declarations, and interaction definitions. The
        validation step helps highlight issues that could cause import failures, and the QTI player lets you
        preview behavior before export. That combination reduces surprises when you upload to your LMS.
      </p>

      <h2>Validation and quality</h2>
      <h3>How does validation work?</h3>
      <p>
        Validation checks for missing identifiers, incorrect scoring structures, and required interaction data.
        The goal is to catch problems before they reach an LMS. When the QTI converter flags an error, teams can
        fix it in the source data and regenerate clean output. This reduces the time spent debugging XML and keeps
        your conversion pipeline predictable.
      </p>
      <h3>Why use the QTI player for preview?</h3>
      <p>
        Previewing items ensures the converted content behaves as intended. The QTI player renders the assessment
        item so you can verify layout, interaction flow, and feedback. This is especially useful when you convert
        CSV to QTI at scale, because a quick visual scan can reveal formatting issues that validation rules do not
        always catch. It also helps content teams align on expectations before publishing.
      </p>

      <h2>Workflow and scale</h2>
      <h3>Is the QTI converter suitable for large item banks?</h3>
      <p>
        Yes. The converter is designed for repeatable, template driven workflows. By reusing mappings and keeping
        a consistent schema, teams can process thousands of questions with fewer errors. The online QTI generator
        also supports mixed interaction types, which is helpful when large item banks include multiple question
        formats. The result is a workflow that scales without sacrificing quality.
      </p>
      <h3>Can I use this tool for ongoing updates?</h3>
      <p>
        Many teams use the QTI quiz tool for ongoing content updates rather than one time migrations. As new
        items are authored in spreadsheets, they can be converted, validated, and exported with the same process.
        This repeatability makes it easier to maintain a living item bank and ensures new content stays aligned
        with the same QTI structure and naming conventions.
      </p>

      <h2>Getting started</h2>
      <h3>What is the fastest way to start?</h3>
      <p>
        Start with a small CSV sample that includes prompts, choices, and correct answers. Run it through the QTI
        converter, preview the output in the QTI player, and validate the XML. Once the workflow is clear, scale
        up to full item banks. This step by step approach helps teams build confidence before processing large
        volumes of assessments.
      </p>
      <h3>What if my data does not match the template?</h3>
      <p>
        If your data is inconsistent, the converter can still help by highlighting missing fields and invalid
        mappings. Often, a quick cleanup in your spreadsheet resolves the issue. Because the online QTI generator
        uses explicit mappings, you can adjust columns without rewriting your content. This flexibility is useful
        for teams that inherit legacy item banks or work across multiple authoring standards.
      </p>
      </main>
    </div>
  );
};

export default FaqPage;
