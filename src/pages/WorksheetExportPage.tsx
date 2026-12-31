import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import WorksheetPreview from '../components/WorksheetPreview';
import { QTI_SNIPPETS } from '../data/qtiSnippets';
import { usePageMeta } from '../hooks/usePageMeta';
import { createWorksheet, readWorksheetFiles, type WorksheetImport, type WorksheetItem } from '../utils/worksheetImport';
import { createWorksheetDocument, DEFAULT_WORKSHEET_SETTINGS, type WorksheetSettings } from '../utils/worksheetDocument';
import './WorksheetExportPage.css';

type SelectedItem = WorksheetItem & { included: boolean };

export default function WorksheetExportPage() {
  const [xml, setXml] = useState('');
  const [items, setItems] = useState<SelectedItem[]>([]);
  const [settings, setSettings] = useState(DEFAULT_WORKSHEET_SETTINGS);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const urls = useRef<string[]>([]);
  const batch = useRef(0);
  const mounted = useRef(true);

  usePageMeta({
    title: 'Print & PDF Worksheet Export | QTI Elite',
    description: 'Turn QTI 2.1, 2.2, and 3.0 XML items and ZIP packages into printable worksheets and separate teacher answer keys. Choose A4 or Letter and save as PDF.',
    canonicalUrl: 'https://qti-player-phi.vercel.app/tools/pdf-worksheet-export',
  });
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; urls.current.forEach(url => URL.revokeObjectURL(url)); };
  }, []);

  const selected = useMemo(() => items.filter(item => item.included), [items]);
  const html = useMemo(() => createWorksheetDocument(selected, settings), [selected, settings]);
  const reviewNotes = [...new Set([...warnings, ...items.flatMap(item => item.warnings.map(warning => `${item.title}: ${warning}`))])];

  function add(result: WorksheetImport) {
    const prefix = ++batch.current;
    urls.current.push(...result.urls);
    setItems(previous => [...previous, ...result.items.map(item => ({ ...item, key: `${prefix}:${item.key}`, included: true }))]);
    setWarnings(previous => [...previous, ...result.warnings]);
    setError(''); setMessage(`Added ${result.items.length} ${result.items.length === 1 ? 'question' : 'questions'}.`);
  }

  function addXml() {
    setMessage('');
    if (!xml.trim()) { setError('Paste a QTI assessment item before adding it.'); return; }
    try { add(createWorksheet(new Map([['pasted.xml', new TextEncoder().encode(xml)]]))); setXml(''); }
    catch (error) { setError(error instanceof Error ? error.message : 'Could not import this XML.'); }
  }

  async function importFiles(input: HTMLInputElement) {
    const files = [...input.files ?? []];
    if (!files.length) return;
    setBusy(true); setError(''); setMessage('Reading files…');
    try {
      const result = await readWorksheetFiles(files);
      if (mounted.current) add(result);
      else result.urls.forEach(url => URL.revokeObjectURL(url));
    }
    catch (error) { if (mounted.current) { setError(error instanceof Error ? error.message : 'Could not import the selected files.'); setMessage(''); } }
    finally { if (mounted.current) setBusy(false); input.value = ''; }
  }

  function addSample() {
    const samples = QTI_SNIPPETS.filter(snippet => ['single-choice', 'gap-match', 'mathml', 'extended-text'].includes(snippet.id));
    add(createWorksheet(new Map(samples.map(sample => [`${sample.id}.xml`, new TextEncoder().encode(sample.xml)]))));
  }

  function clear() {
    urls.current.forEach(url => URL.revokeObjectURL(url)); urls.current = [];
    setItems([]); setWarnings([]); setError(''); setMessage('All questions cleared.');
  }

  function move(index: number, offset: number) {
    setItems(previous => { const next = [...previous]; [next[index], next[index + offset]] = [next[index + offset], next[index]]; return next; });
  }

  function update<K extends keyof WorksheetSettings>(key: K, value: WorksheetSettings[K]) {
    setSettings(previous => ({ ...previous, [key]: value }));
  }

  return (
    <main className="worksheet-tool">
      <div className="worksheet-shell">
        <header className="worksheet-header">
          <Link to="/" className="x-home" aria-label="Back to homepage" title="Back to homepage">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/></svg>
          </Link>
          <h1>Print &amp; PDF Worksheet Export</h1>
        </header>

        <div className="worksheet-workspace">
          <div className="worksheet-controls">
            <section className="worksheet-card" aria-labelledby="worksheet-import-title">
              <h2 id="worksheet-import-title">Add questions</h2>
              <p className="worksheet-help">Paste a QTI item or import XML files and ZIP packages. Questions are added to your collection.</p>
              <label htmlFor="worksheet-xml">QTI XML</label>
              <textarea id="worksheet-xml" spellCheck={false} value={xml} onChange={event => setXml(event.target.value)} placeholder="Paste QTI 2.1, 2.2, or 3.0 XML…"/>
              <div className="worksheet-toolbar">
                <button type="button" className="worksheet-primary" onClick={addXml} disabled={busy}>Add XML</button>
                <button type="button" onClick={() => fileInput.current?.click()} disabled={busy}>Add files</button>
                <button type="button" onClick={addSample} disabled={busy}>Add sample</button>
              </div>
              <input ref={fileInput} type="file" accept=".xml,.zip,.png,.jpg,.jpeg,.svg,.gif,.webp" multiple hidden onChange={event => void importFiles(event.currentTarget)}/>
              <p className="worksheet-help">Include image files with the XML, or upload a ZIP to preserve asset folders. Files stay in your browser.</p>
              {error && <p className="worksheet-error" role="alert">{error}</p>}
              <p className="worksheet-status" role="status">{message}</p>
            </section>

            <section className="worksheet-card" aria-labelledby="worksheet-settings-title">
              <h2 id="worksheet-settings-title">Worksheet settings</h2>
              <label htmlFor="worksheet-title">Title</label>
              <input id="worksheet-title" type="text" maxLength={160} value={settings.title} onChange={event => update('title', event.target.value)}/>
              <label htmlFor="worksheet-instructions">Instructions</label>
              <textarea id="worksheet-instructions" rows={3} maxLength={3000} value={settings.instructions} onChange={event => update('instructions', event.target.value)}/>
              <div className="worksheet-setting-row">
                <div><label htmlFor="worksheet-paper">Paper</label><select id="worksheet-paper" value={settings.paper} onChange={event => update('paper', event.target.value as WorksheetSettings['paper'])}><option>A4</option><option>Letter</option></select></div>
                <div><label htmlFor="worksheet-lines">Answer lines</label><select id="worksheet-lines" value={settings.answerLines} onChange={event => update('answerLines', Number(event.target.value))}>{[2, 4, 6, 8, 10].map(lines => <option key={lines} value={lines}>{lines}</option>)}</select></div>
              </div>
              <label htmlFor="worksheet-mode">Document</label>
              <select id="worksheet-mode" value={settings.mode} onChange={event => update('mode', event.target.value as WorksheetSettings['mode'])}><option value="student">Student worksheet</option><option value="key">Teacher answer key</option><option value="both">Worksheet + answer key</option></select>
              <label className="worksheet-check"><input type="checkbox" checked={settings.nameDate} onChange={event => update('nameDate', event.target.checked)}/>Name and date fields</label>
              <label className="worksheet-check"><input type="checkbox" checked={settings.itemTitles} onChange={event => update('itemTitles', event.target.checked)}/>Show item titles</label>
              <label className="worksheet-check"><input type="checkbox" checked={settings.onePerPage} onChange={event => update('onePerPage', event.target.checked)}/>One question per page</label>
            </section>

            <section className="worksheet-card worksheet-collection" aria-labelledby="worksheet-collection-title">
              <div className="worksheet-section-bar"><h2 id="worksheet-collection-title">Questions ({selected.length}/{items.length})</h2>{items.length > 0 && <button type="button" onClick={clear} disabled={busy}>Clear all</button>}</div>
              {items.length ? <ol className="worksheet-item-list">{items.map((item, index) => <li key={item.key}>
                <label className="worksheet-item-label"><input type="checkbox" checked={item.included} onChange={() => setItems(previous => previous.map(current => current.key === item.key ? { ...current, included: !current.included } : current))}/><span><strong>{item.title}</strong><small>{item.identifier}</small></span></label>
                <div className="worksheet-item-actions"><button type="button" aria-label={`Move ${item.title} up`} disabled={index === 0} onClick={() => move(index, -1)}>↑</button><button type="button" aria-label={`Move ${item.title} down`} disabled={index === items.length - 1} onClick={() => move(index, 1)}>↓</button><button type="button" aria-label={`Remove ${item.title}`} onClick={() => setItems(previous => previous.filter(current => current.key !== item.key))}>Remove</button></div>
              </li>)}</ol> : <p className="worksheet-help">Add questions to choose their order and inclusion.</p>}
              {reviewNotes.length > 0 && <details className="worksheet-review"><summary>Review notes ({reviewNotes.length})</summary><ul>{reviewNotes.map(note => <li key={note}>{note}</li>)}</ul></details>}
            </section>
          </div>
          {selected.length ? <WorksheetPreview key={html} html={html} count={selected.length}/> : <section className="worksheet-empty worksheet-card"><h2>Your worksheet preview</h2><p>{items.length ? 'Select at least one question to prepare a document.' : 'Add XML, import files, or try the sample to build a printable worksheet and teacher answer key.'}</p>{!items.length && <button type="button" onClick={addSample} disabled={busy}>Add sample questions</button>}</section>}
        </div>
      </div>
    </main>
  );
}
