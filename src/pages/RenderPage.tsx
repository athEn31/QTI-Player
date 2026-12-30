import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { usePageMeta } from '../hooks/usePageMeta'
import { mountQTIRenderer } from '../utils/qtiRendererEngine'
import './RenderPage.css'

function readSharedXml(): string {
  if (!location.hash.startsWith('#qti=')) return ''
  try {
    const bytes = Uint8Array.from(atob(decodeURIComponent(location.hash.slice(5))), c => c.charCodeAt(0))
    return new TextDecoder().decode(bytes)
  } catch {
    return ''
  }
}

export default function RenderPage() {
  const rootRef = useRef<HTMLDivElement>(null)

  usePageMeta({
    title: 'QTI Renderer | Online QTI 3.0 & 2.1 XML Player — QTI Elite',
    description: 'Free online QTI Renderer to preview QTI 2.1, 2.2 & 3.0 XML items and ZIP packages, test response processing rules, inspect debug state, and listen with TTS.',
    canonicalUrl: 'https://qti-player-phi.vercel.app/render',
    keywords: 'QTI renderer, QTI 3.0 player, QTI 2.1 viewer, QTI XML preview, IMS QTI package player, QTI response processing tester',
  })

  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    return mountQTIRenderer(el, { initialXml: readSharedXml() })
  }, [])

  return (
    <div className="qti-renderer-root" ref={rootRef}>
      <header className="x-bar">
        <Link to="/" className="x-home" aria-label="Back to homepage" title="Back to homepage">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 10.5 12 3l9 7.5" />
            <path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5" />
          </svg>
        </Link>
        <h1>QTI Renderer</h1>
      </header>
      <main>
        <section aria-label="QTI code">
          <label htmlFor="xml" className="x-sr">QTI code</label>
          <textarea
            id="xml"
            spellCheck={false}
            placeholder="Paste your QTI code here, or drop an .xml or .zip file"
          />
          <div id="tools" className="x-bar">
            <button id="bParse" className="x-main" title="Ctrl+Enter">Preview</button>
            <button id="bClear">Clear</button>
            <button id="bOpen">Open file</button>
            <input type="file" id="file" accept=".xml,.zip" multiple hidden />
            <select id="sample" aria-label="Load a sample">
              <option value="">Load a sample</option>
            </select>
            <label>
              Time limit <input type="number" id="sec" min={0} max={86400} placeholder="sec" />
            </label>
            <button id="bDebug">Show debug</button>
            <label className="x-sw">
              <input type="checkbox" role="switch" id="ttsOn" /> TTS
            </label>
          </div>
          <p id="err" role="alert"></p>
        </section>

        <div id="meta" className="x-bar" hidden>
          <span id="type"></span>
          <span id="pager" className="x-bar">
            <button id="bPrev">Previous</button>
            <select id="pick" aria-label="Question"></select>
            <button id="bNext">Next</button>
          </span>
          <strong id="clock"></strong>
          <code id="ident" className="x-push"></code>
        </div>

        <article id="card" hidden>
          <div id="reader" className="x-bar" hidden>
            <label>
              Speed{' '}
              <select id="vRate" defaultValue="1">
                <option>0.6</option>
                <option>0.8</option>
                <option>1</option>
                <option>1.2</option>
                <option>1.5</option>
                <option>2</option>
              </select>
            </label>
            <label>
              Voice <select id="vVoice"></select>
            </label>
          </div>
          <h2 id="qtitle"></h2>
          <div id="body"></div>
          <button id="bSubmit" className="x-main">Submit answer</button>
          <section id="result" hidden>
            <p id="verdict" tabIndex={-1}></p>
            <div id="explain"></div>
            <button id="bReset" className="x-main">Reset and try again</button>
          </section>
        </article>

        <section id="debug" aria-label="Debug" hidden>
          <details open>
            <summary>Response state</summary>
            <pre id="dState"></pre>
          </details>
          <details>
            <summary id="sWarn">Warnings</summary>
            <pre id="dWarn"></pre>
          </details>
          <details>
            <summary>Outcome variables</summary>
            <pre id="dOut"></pre>
          </details>
          <details>
            <summary>Item metadata</summary>
            <pre id="dMeta"></pre>
          </details>
          <details>
            <summary>Raw XML</summary>
            <pre id="dXml"></pre>
          </details>
        </section>
      </main>
      <div id="toast" role="status"></div>
    </div>
  )
}
