import { useState } from 'react';
import { Link } from 'react-router-dom';
import { usePageMeta } from '../hooks/usePageMeta';
import './HtmlViewer.css';

// Apply the policy before user markup, including when a full document is pasted.
const previewStart = `<!doctype html>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">`;

export default function HtmlViewer() {
  const [source, setSource] = useState('');
  usePageMeta({
    title: 'HTML Viewer | QTI Elite',
    description: 'Paste HTML and CSS to preview a document in your browser.',
    canonicalUrl: 'https://qti-player-phi.vercel.app/html',
    keywords: 'HTML viewer, CSS preview',
  });

  return (
    <main className="html-viewer">
      <header>
        <Link to="/">← Tools</Link>
        <h1>HTML Viewer</h1>
      </header>
      <div className="html-panes">
        <section>
          <label htmlFor="html-source">HTML source</label>
          <textarea id="html-source" spellCheck={false} placeholder="Paste HTML and CSS here…"
            value={source} onChange={event => setSource(event.target.value)} />
        </section>
        <section>
          <h2>Live Preview</h2>
          <iframe title="HTML preview" sandbox="" referrerPolicy="no-referrer"
            srcDoc={previewStart + source} />
        </section>
      </div>
      <small>Scripts and external resources are disabled in the preview.</small>
    </main>
  );
}
