import { useRef, useState } from 'react';
import { FeedbackModal } from './FeedbackModal';
import { shouldTriggerFeedback } from '../utils/feedbackPrompt';

export default function WorksheetPreview({ html, count }: { html: string; count: number }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [imageErrors, setImageErrors] = useState(0);
  const [error, setError] = useState('');
  const [fbOpen, setFbOpen] = useState(false);

  function print() {
    try {
      frame.current?.contentWindow?.focus();
      frame.current?.contentWindow?.print();
      if (shouldTriggerFeedback('worksheet_export', 1, true)) setFbOpen(true);
    }
    catch { setError('Printing is unavailable in this browser. Open this tool in a desktop browser and try again.'); }
  }

  return (
    <section className="worksheet-preview" aria-labelledby="worksheet-preview-title">
      <div className="worksheet-preview-bar">
        <div><h2 id="worksheet-preview-title">Document preview</h2><p>{count} {count === 1 ? 'question' : 'questions'}</p></div>
        <button type="button" className="worksheet-primary" disabled={!ready} onClick={print}>Print / Save PDF</button>
      </div>
      <p className="worksheet-print-help">Choose “Save as PDF” in the print dialog to export a PDF. Turn off browser headers and footers for a clean worksheet.</p>
      {imageErrors > 0 && <p className="worksheet-warning" role="status">{imageErrors} {imageErrors === 1 ? 'image could' : 'images could'} not load. Check the source assets before printing.</p>}
      {error && <p className="worksheet-error" role="alert">{error}</p>}
      {!ready && <p className="worksheet-loading" role="status">Preparing document…</p>}
      <iframe ref={frame} title="Printable worksheet document" srcDoc={html} sandbox="allow-same-origin allow-modals" onLoad={() => {
        const doc = frame.current?.contentDocument;
        if (!doc?.documentElement.hasAttribute('data-worksheet')) return;
        setImageErrors([...doc.images].filter(image => !image.naturalWidth).length);
        setReady(true);
      }} />
      <FeedbackModal open={fbOpen} onClose={() => setFbOpen(false)} tool="worksheet-export" />
    </section>
  );
}
