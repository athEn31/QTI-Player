import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { usePageMeta } from '../hooks/usePageMeta';
import { HTML_SAMPLE, mountHtmlTTS, renderSafeHtml } from '../utils/htmlViewerEngine';
import { FeedbackModal } from '../components/FeedbackModal';
import { shouldTriggerFeedback } from '../utils/feedbackPrompt';
import './HtmlViewer.css';

export default function HtmlViewer() {
  const [source, setSource] = useState('');
  const [rendered, setRendered] = useState('');
  const [ttsOn, setTtsOn] = useState(false);
  const [splitPct, setSplitPct] = useState(46);
  const [dragging, setDragging] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [fbOpen, setFbOpen] = useState(false);

  const panesRef = useRef<HTMLDivElement>(null);
  const previewBodyRef = useRef<HTMLDivElement>(null);
  const rateRef = useRef<HTMLSelectElement>(null);
  const voiceRef = useRef<HTMLSelectElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const ttsCtrlRef = useRef<ReturnType<typeof mountHtmlTTS> | null>(null);
  const toastTimerRef = useRef<number | undefined>(undefined);

  usePageMeta({
    title: 'HTML Viewer | QTI Elite',
    description: 'Paste HTML and CSS to preview a document in your browser.',
    canonicalUrl: 'https://qti-player-phi.vercel.app/html',
    keywords: 'HTML viewer, CSS preview',
  });

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(''), 4500);
  }, []);

  useEffect(() => {
    const body = previewBodyRef.current;
    const rate = rateRef.current;
    const voice = voiceRef.current;
    if (!body || !rate || !voice) return;
    const ctrl = mountHtmlTTS(body, rate, voice, showToast);
    ttsCtrlRef.current = ctrl;
    return () => {
      ctrl.dispose();
      ttsCtrlRef.current = null;
      window.clearTimeout(toastTimerRef.current);
    };
  }, [showToast]);

  useEffect(() => {
    const timer = window.setTimeout(() => setRendered(source), 250);
    return () => window.clearTimeout(timer);
  }, [source]);

  useEffect(() => {
    const body = previewBodyRef.current;
    if (!body) return;
    ttsCtrlRef.current?.stop();
    renderSafeHtml(rendered, body);
    ttsCtrlRef.current?.refreshIcons();
  }, [rendered]);

  useEffect(() => {
    ttsCtrlRef.current?.setEnabled(ttsOn);
  }, [ttsOn]);

  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    setDragging(true);
    const onMove = (ev: PointerEvent) => {
      const container = panesRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = ((ev.clientX - rect.left) / rect.width) * 100;
      setSplitPct(Math.min(80, Math.max(20, Math.round(pct * 10) / 10)));
    };
    const onUp = () => {
      setDragging(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const onResizerKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setSplitPct(p => Math.max(20, p - 2));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setSplitPct(p => Math.min(80, p + 2));
    }
  };

  const loadFile = async (file: File) => {
    const text = await file.text();
    setSource(text);
    setRendered(text);
  };

  const lineCount = source ? source.split('\n').length : 0;

  return (
    <div className="html-viewer-root">
      <header className="html-viewer-header">
        <div className="html-viewer-bar">
          <Link to="/" className="x-home" aria-label="Back to homepage" title="Back to homepage">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 10.5 12 3l9 7.5" />
              <path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5" />
            </svg>
          </Link>
          <h1>HTML Viewer</h1>
        </div>

        <div className="html-viewer-bar html-viewer-tools">
          <button type="button" className="x-main" title="Ctrl+Enter" disabled={!source.trim()} onClick={() => setRendered(source)}>
            Preview
          </button>
          <button type="button" disabled={!source.trim()} onClick={() => { setSource(''); setRendered(''); }}>
            Clear
          </button>
          <button type="button" onClick={() => fileRef.current?.click()}>
            Open file
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".html,.htm,.txt"
            hidden
            onChange={e => {
              const f = e.target.files?.[0];
              if (f) void loadFile(f);
              e.target.value = '';
            }}
          />
          <button type="button" onClick={() => {
            setSource(HTML_SAMPLE);
            setRendered(HTML_SAMPLE);
            if (shouldTriggerFeedback('html_viewer', 1, true)) setFbOpen(true);
          }}>
            Load sample
          </button>
          <label className="x-sw">
            <input
              type="checkbox"
              role="switch"
              checked={ttsOn}
              onChange={e => {
                setTtsOn(e.target.checked);
                if (e.target.checked && shouldTriggerFeedback('html_viewer', 1, true)) setFbOpen(true);
              }}
            /> TTS
          </label>
        </div>
      </header>

      <div className="html-panes" ref={panesRef}>
        <section className="html-pane html-pane-editor" style={{ width: `${splitPct}%` }}>
          <div className="html-pane-head">
            <label htmlFor="html-source">HTML &amp; CSS source</label>
            <small>{lineCount} {lineCount === 1 ? 'line' : 'lines'}</small>
          </div>
          <textarea
            id="html-source"
            spellCheck={false}
            className={dragOver ? 'x-over' : ''}
            placeholder="Paste your HTML and CSS code here, or drop an .html file"
            value={source}
            onChange={e => setSource(e.target.value)}
            onKeyDown={e => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                setRendered(source);
              }
            }}
            onDragOver={e => {
              if (e.dataTransfer?.types.includes('Files')) {
                e.preventDefault();
                setDragOver(true);
              }
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={e => {
              setDragOver(false);
              if (e.dataTransfer?.files?.[0]) {
                e.preventDefault();
                void loadFile(e.dataTransfer.files[0]);
              }
            }}
          />
        </section>

        <div
          className={`html-resizer${dragging ? ' is-dragging' : ''}`}
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize editor and preview panes"
          aria-valuemin={20}
          aria-valuemax={80}
          aria-valuenow={Math.round(splitPct)}
          tabIndex={0}
          onPointerDown={startResize}
          onKeyDown={onResizerKeyDown}
        />

        <section className="html-pane html-pane-preview" aria-label="Live Preview">
          <div className="html-pane-head">
            <h2>Live Preview</h2>
            <small>{Math.round(splitPct)}% / {Math.round(100 - splitPct)}%</small>
          </div>

          <div className="html-viewer-bar html-reader" hidden={!ttsOn}>
            <label>
              Speed{' '}
              <select ref={rateRef} defaultValue="1">
                <option>0.6</option>
                <option>0.8</option>
                <option>1</option>
                <option>1.2</option>
                <option>1.5</option>
                <option>2</option>
              </select>
            </label>
            <label>
              Voice <select ref={voiceRef}></select>
            </label>
          </div>

          <div className="html-preview-scroll">
            {!rendered.trim() && (
              <div className="html-preview-empty">
                <div>
                  <p>Paste HTML and CSS on the left or click <strong>Load sample</strong> to preview.</p>
                </div>
              </div>
            )}
            <div ref={previewBodyRef} className="html-preview-body" hidden={!rendered.trim()} />
          </div>
        </section>
      </div>

      <footer className="html-viewer-footer">
        <small>Scripts and unsafe elements are disabled in the preview. Drag the divider to adjust width.</small>
      </footer>

      <div className="html-viewer-toast" role="status">{toastMsg}</div>
      <FeedbackModal open={fbOpen} onClose={() => setFbOpen(false)} tool="html-viewer" onNotify={showToast} />
    </div>
  );
}
