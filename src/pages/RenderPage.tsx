import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { parseQTI, type QTIData } from '../utils/QTIParser'
import { diagnoseXML } from '../utils/XMLDiagnostics'
import QTIPlayer from '../components/QTIPlayer'
import XMLCodeEditor from '../components/XMLCodeEditor'
import type { Voice } from '../components/Speech'
import { usePageMeta } from '../hooks/usePageMeta'
import { usePersistedState } from '../hooks/usePersistedState'
import AdBanner from '../components/AdBanner'
import sample from '../../sample_qti.xml?raw'
import './RenderPage.css'

function preview(xml: string) {
  if (!xml.trim()) return { data: null, diagnostics: [], error: '' }
  const diagnostics = diagnoseXML(xml)
  try {
    const data: QTIData = parseQTI(xml)
    return { data, diagnostics, error: '' }
  } catch (error) {
    return { data: null, diagnostics, error: error instanceof Error ? error.message : 'Invalid XML' }
  }
}

export default function RenderPage() {
  const [xml, setXml] = usePersistedState('qti_render_code', '')
  const [rendered, setRendered] = useState('')
  const [enabled, enable] = useState(false)
  const [voice, setVoice] = useState<Voice>('basic')
  const [speechStatus, report] = useState('')
  const [expanded, expand] = useState(false)
  const { data, diagnostics, error } = useMemo(() => preview(rendered), [rendered])
  const errors = diagnostics.filter(d => d.severity === 'error')
  const busy = xml !== rendered
  const lineCount = xml.split('\n').length

  usePageMeta({
    title: 'QTI Renderer | QTI Elite',
    description: 'Preview QTI questions and check answers, explanations and audio.',
    canonicalUrl: 'https://qti-player-phi.vercel.app/render',
  })
  useEffect(() => {
    if (!location.hash.startsWith('#qti=')) return
    try {
      const bytes = Uint8Array.from(atob(decodeURIComponent(location.hash.slice(5))), c => c.charCodeAt(0))
      setXml(new TextDecoder().decode(bytes))
    } catch { /* Keep the saved draft when a shared URL is incomplete. */ }
  }, [setXml])
  useEffect(() => {
    const timer = setTimeout(() => setRendered(xml), 350)
    return () => clearTimeout(timer)
  }, [xml])

  return <main className="render-page">
    <header className="renderer-bar">
      <div>
        <Link to="/" aria-label="Back to tools" title="Back to tools">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7">
            <path d="M17 10H3m6-6-6 6 6 6"/>
          </svg>
        </Link>
        <h1>QTI Renderer</h1>
      </div>
      <div>
        {enabled && <select aria-label="Speech voice" value={voice} onChange={e => setVoice(e.target.value as Voice)}>
          <option value="basic">Basic · English</option>
          <option value="neural">Kokoro · English (~92 MB)</option>
        </select>}
        <button className="speech-toggle" role="switch" aria-checked={enabled} onClick={() => enable(!enabled)}>
          Enable TTS <span />
        </button>
      </div>
    </header>
    <section className="editor-section" hidden={expanded}>
      <div className="section-header">
        <h2><span aria-hidden="true">&lt;/&gt;</span> XML Source</h2>
        <div>
          <small>{lineCount} {lineCount === 1 ? 'line' : 'lines'}</small>
          <button className="render-now" disabled={!xml.trim()} onClick={() => setRendered(xml)}>Render</button>
        </div>
      </div>
      <XMLCodeEditor value={xml} onChange={setXml} placeholder="Paste QTI XML here…" diagnostics={diagnostics}/>
    </section>
    <section className="preview-section">
      <div className="section-header">
        <h2>Live Preview</h2>
        <div>
          {enabled && speechStatus && <small role="status">{speechStatus}</small>}
          {busy ? <small>Updating…</small> : errors.length ?
            <small className="xml-warning" title={errors[0].message}>Line {errors[0].line} · {errors.length} {errors.length === 1 ? 'error' : 'errors'}</small>
            : data && <small className="preview-ready">Rendered</small>}
          <button className="expand-toggle" onClick={() => expand(!expanded)}>{expanded ? 'Show XML' : 'Expand'}</button>
        </div>
      </div>
      <div key={rendered} className="preview-container" role="region" aria-label="Live Preview" tabIndex={0}>
        {data ? <>
          <QTIPlayer data={data} voice={enabled ? voice : 'off'} report={report}/>
          <AdBanner slot="3333333333" format="rectangle" />
        </> : <div className="empty-preview">
          <svg width="46" height="46" viewBox="0 0 46 46" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="4" y="7" width="38" height="32" rx="5"/><path d="M5 16h36M11 12h2m3 0h2m1 10 9 5-9 5z" strokeLinejoin="round"/>
          </svg>
          <h3>{error ? 'Check your XML' : 'Preview a question'}</h3>
          <p>{error ? (errors[0]?.message || error) : 'Paste XML above or try a sample item.'}</p>
          {!xml.trim() && <button onClick={() => { setXml(sample); setRendered(sample) }}>Load sample</button>}
        </div>}
      </div>
    </section>
  </main>
}
