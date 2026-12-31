import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getSnippetRendererUrl, type QTISnippet } from '../data/qtiSnippets';
import { FeedbackModal } from './FeedbackModal';
import { shouldTriggerFeedback } from '../utils/feedbackPrompt';

export default function SnippetDetail({ snippet }: { snippet: QTISnippet }) {
  const [message, setMessage] = useState('');
  const [fbOpen, setFbOpen] = useState(false);
  const codeRef = useRef<HTMLPreElement>(null);

  async function copyXml() {
    try {
      await navigator.clipboard.writeText(snippet.xml);
      setMessage('XML copied to clipboard.');
      if (shouldTriggerFeedback('snippet_library', 1, true)) setFbOpen(true);
    } catch {
      if (codeRef.current) {
        codeRef.current.focus();
        window.getSelection()?.selectAllChildren(codeRef.current);
      }
      setMessage('Clipboard unavailable. XML selected: use your copy shortcut, or download the XML.');
    }
  }

  function downloadXml() {
    const url = URL.createObjectURL(new Blob([snippet.xml], { type: 'application/xml;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${snippet.id}.xml`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage('XML download started.');
    if (shouldTriggerFeedback('snippet_library', 1, true)) setFbOpen(true);
  }

  return (
    <article className="snippet-detail" aria-labelledby="snippet-title">
      <header className="snippet-detail-header">
        <div className="snippet-meta">
          <span>{snippet.category}</span>
          <span className={snippet.preview ? 'snippet-ready' : ''}>
            {snippet.preview ? 'Preview available' : 'Setup / player required'}
          </span>
        </div>
        <h2 id="snippet-title">{snippet.title}</h2>
        <p>{snippet.description}</p>
        <div className="snippet-tags" aria-label="Keywords">
          {snippet.tags.map(tag => <span key={tag}>{tag}</span>)}
        </div>
      </header>

      <div className="snippet-actions">
        <button type="button" className="snippet-primary" onClick={copyXml}>Copy XML</button>
        <button type="button" onClick={downloadXml}>Download XML</button>
        {snippet.preview && <Link to={getSnippetRendererUrl(snippet.xml)}>Open in Renderer <span aria-hidden="true">↗</span></Link>}
      </div>
      <p className="snippet-status" role="status">{message}</p>

      <section className="snippet-guidance" aria-label="Template guidance">
        <p><strong>Scoring:</strong> {snippet.scoring}</p>
        <ul>{snippet.notes.map(note => <li key={note}>{note}</li>)}</ul>
        {snippet.assets && (
          <div className="snippet-assets">
            <strong>Required assets:</strong>
            {snippet.assets.map(asset => <a key={asset.path} href={asset.url} download={asset.path.split('/').pop()}>Download {asset.path}</a>)}
          </div>
        )}
      </section>

      <div className="snippet-code-heading">
        <h3>Complete QTI 3.0 item</h3>
        <span>{snippet.xml.split('\n').length} lines · XML</span>
      </div>
      <pre ref={codeRef} className="snippet-code" tabIndex={0} aria-label={`${snippet.title} XML`}><code>{snippet.xml}</code></pre>
      <p className="snippet-code-note">Includes response declarations and answer keys. Review these before sharing with candidates.</p>
      <FeedbackModal open={fbOpen} onClose={() => setFbOpen(false)} tool="snippet-library" />
    </article>
  );
}
