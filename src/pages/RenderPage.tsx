import { useEffect, useRef, useState } from 'react'
import { Bug, Eraser, FolderOpen, LogOut } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { usePageMeta } from '../hooks/usePageMeta'
import { CustomSelect } from '../components/CustomSelect'
import { mountQTIRenderer, QTI_SAMPLES } from '../utils/qtiRendererEngine'
import { DailyLimitError, requestAiQtiFix } from '../utils/aiFix'
import { getUserRequestCount, isSupabaseConfigured, supabase } from '../utils/supabase'
import './RenderPage.css'

const sampleOptions = Object.keys(QTI_SAMPLES).map(name => ({ value: name, label: name }))

const FREE_DAILY_LIMIT = 10
const RENDER_COUNT_KEY = 'qti_session_render_count'
const FEEDBACK_INTERVAL = 75
type FeedbackCategory = 'improvement' | 'feature' | 'bug'

const INDIVIDUAL_PLANS = [
  {
    name: 'Starter',
    price: '$3',
    unit: '/ user / mo',
    limit: '100 requests / day',
    note: 'Up to 3,000 AI fixes/month with fast patch mode.',
    popular: false,
  },
  {
    name: 'Pro',
    price: '$7',
    unit: '/ user / mo',
    limit: '300 requests / day',
    note: 'Up to 9,000 AI fixes/month with priority routing.',
    popular: true,
  },
  {
    name: 'Power',
    price: '$15',
    unit: '/ user / mo',
    limit: '1,000 requests / day',
    note: 'Up to 30,000 AI fixes/month for heavy authoring.',
    popular: false,
  },
]

const BUSINESS_PLANS = [
  {
    name: 'Business (5 Users)',
    price: '$14',
    unit: '/ month',
    limit: '5 seats · 100 req / day / seat',
    note: '500 team requests/day total (~$2.80/user/mo).',
    popular: true,
  },
  {
    name: 'Business Scale (15 Users)',
    price: '$39',
    unit: '/ month',
    limit: '15 seats · 150 req / day / seat',
    note: '2,250 team requests/day for assessment teams.',
    popular: false,
  },
]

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
  const rendererRef = useRef<ReturnType<typeof mountQTIRenderer> | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const [fbOpen, setFbOpen] = useState(false)
  const [fbCategory, setFbCategory] = useState<FeedbackCategory>('improvement')
  const [fbMessage, setFbMessage] = useState('')
  const [fbSending, setFbSending] = useState(false)

  const [session, setSession] = useState<Session | null>(null)
  const [requestCount, setRequestCount] = useState<number>(0)
  const [dailyUsed, setDailyUsed] = useState<number>(0)
  const [pricingOpen, setPricingOpen] = useState(false)
  const [pricingTab, setPricingTab] = useState<'individual' | 'business'>('individual')
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'signup' | 'signin'>('signup')
  const [authEmail, setAuthEmail] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [authMsg, setAuthMsg] = useState('')
  const [authErr, setAuthErr] = useState('')

  const [aiOpen, setAiOpen] = useState(false)
  const [aiPrompt, setAiPrompt] = useState('')
  const [aiFixing, setAiFixing] = useState(false)
  const [aiSlow, setAiSlow] = useState(false)

  useEffect(() => {
    if (!aiFixing) {
      setAiSlow(false)
      return
    }
    const timer = window.setTimeout(() => setAiSlow(true), 45_000)
    return () => window.clearTimeout(timer)
  }, [aiFixing])

  usePageMeta({
    title: 'QTI Renderer | Online QTI 3.0 & 2.1 XML Player — QTI Elite',
    description: 'Free online QTI Renderer to preview QTI 2.1, 2.2 & 3.0 XML items and ZIP packages, test response processing rules, inspect debug state, and listen with TTS.',
    canonicalUrl: 'https://qti-player-phi.vercel.app/render',
    keywords: 'QTI renderer, QTI 3.0 player, QTI 2.1 viewer, QTI XML preview, IMS QTI package player, QTI response processing tester',
  })

  useEffect(() => {
    if (!supabase) return
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      if (data.session?.user) {
        void getUserRequestCount(data.session.user.id).then(c => {
          setRequestCount(c.total)
          setDailyUsed(c.daily)
        })
      }
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      if (nextSession?.user) {
        setAuthOpen(false)
        setAiOpen(true)
        void getUserRequestCount(nextSession.user.id).then(c => {
          setRequestCount(c.total)
          setDailyUsed(c.daily)
        })
      } else {
        setRequestCount(0)
        setDailyUsed(0)
      }
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    const renderer = mountQTIRenderer(el, {
      initialXml: readSharedXml(),
      onRender: () => {
        try {
          const next = (Number(sessionStorage.getItem(RENDER_COUNT_KEY)) || 0) + 1
          sessionStorage.setItem(RENDER_COUNT_KEY, String(next))
          if (next % FEEDBACK_INTERVAL === 0) {
            setFbOpen(true)
          }
        } catch { /* ignore storage errors */ }
      },
    })
    rendererRef.current = renderer
    return () => {
      rendererRef.current = null
      renderer.dispose()
    }
  }, [])

  const showToast = (msg: string) => {
    const toastEl = rootRef.current?.querySelector<HTMLElement>('#toast')
    if (!toastEl) return
    toastEl.textContent = msg
    window.setTimeout(() => {
      if (toastEl.textContent === msg) toastEl.textContent = ''
    }, 4500)
  }

  const submitFeedback = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!fbMessage.trim() || fbSending) return
    setFbSending(true)
    const payload = {
      category: fbCategory,
      message: fbMessage.trim(),
      url: location.href,
      createdAt: new Date().toISOString(),
    }
    try {
      const endpoint = import.meta.env.VITE_FEEDBACK_ENDPOINT as string | undefined
      if (endpoint) {
        await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
      } else {
        const list = JSON.parse(localStorage.getItem('qti_user_feedback') || '[]') as unknown[]
        list.push(payload)
        localStorage.setItem('qti_user_feedback', JSON.stringify(list))
      }
      setFbOpen(false)
      setFbMessage('')
      showToast('Thank you for your feedback!')
    } catch {
      showToast('Could not send feedback right now.')
    } finally {
      setFbSending(false)
    }
  }

  const handleAiButtonClick = async () => {
    if (!session) {
      setAuthErr('')
      setAuthMsg('')
      setAuthOpen(true)
      return
    }
    const latest = await getUserRequestCount(session.user.id)
    setRequestCount(latest.total)
    setDailyUsed(latest.daily)
    if (latest.daily >= FREE_DAILY_LIMIT) {
      setPricingOpen(true)
      return
    }
    setAiOpen(v => !v)
  }

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!supabase) {
      setAuthErr('Please try again after sometime.')
      return
    }
    setAuthBusy(true)
    setAuthErr('')
    setAuthMsg('')
    try {
      if (authMode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: authEmail.trim(),
          password: authPassword,
        })
        if (error) throw error
        if (!data.session) {
          setAuthMsg('Check your email to confirm your account, then sign in.')
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: authEmail.trim(),
          password: authPassword,
        })
        if (error) throw error
      }
    } catch (err) {
      setAuthErr(err instanceof Error ? err.message : 'Authentication failed.')
    } finally {
      setAuthBusy(false)
    }
  }

  const handleGoogleAuth = async () => {
    if (!supabase) {
      setAuthErr('Please try again after sometime.')
      return
    }
    setAuthBusy(true)
    setAuthErr('')
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/render` },
      })
      if (error) throw error
    } catch (err) {
      setAuthErr(err instanceof Error ? err.message : 'Google sign-in failed.')
      setAuthBusy(false)
    }
  }

  const runAiFix = async () => {
    const root = rootRef.current
    if (!root || aiFixing) return
    if (!session) {
      setAuthOpen(true)
      return
    }
    if (dailyUsed >= FREE_DAILY_LIMIT) {
      const latest = await getUserRequestCount(session.user.id)
      setRequestCount(latest.total)
      setDailyUsed(latest.daily)
      if (latest.daily >= FREE_DAILY_LIMIT) {
        setPricingOpen(true)
        return
      }
    }
    const xmlEl = root.querySelector<HTMLTextAreaElement>('#xml')
    const errEl = root.querySelector<HTMLElement>('#err')
    const parseBtn = root.querySelector<HTMLButtonElement>('#bParse')
    const currentXml = xmlEl?.value || ''

    if (!currentXml.trim()) {
      if (errEl) errEl.textContent = 'Paste some QTI code first.'
      return
    }
    if (!aiPrompt.trim()) {
      if (errEl) errEl.textContent = 'Describe what you want AI to change or fix.'
      return
    }

    if (errEl) errEl.textContent = ''
    setAiFixing(true)
    try {
      const { fixedXml, requestCount: nextCount, dailyUsed: nextDaily } = await requestAiQtiFix(
        currentXml,
        aiPrompt.trim(),
        session.access_token
      )
      if (typeof nextCount === 'number') setRequestCount(nextCount)
      if (typeof nextDaily === 'number') setDailyUsed(nextDaily)
      else setDailyUsed(d => d + 1)
      if (xmlEl && fixedXml !== currentXml) {
        xmlEl.value = fixedXml
        parseBtn?.click()
      }
      setAiOpen(false)
      setAiPrompt('')
      showToast('QTI code updated by AI.')
    } catch (err) {
      if (err instanceof DailyLimitError) {
        setDailyUsed(err.dailyUsed)
        setPricingOpen(true)
      } else if (errEl) {
        errEl.textContent =
          err instanceof Error && /sign in/i.test(err.message)
            ? err.message
            : 'Please try again after sometime.'
      }
    } finally {
      setAiFixing(false)
    }
  }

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
          <div className="xml-editor-wrap">
            <textarea
              id="xml"
              spellCheck={false}
              readOnly={aiFixing}
              placeholder="Paste your QTI code here, or drop an .xml or .zip file"
            />
            {aiFixing && (
              <div className="ai-fix-overlay" role="status" aria-live="polite">
                <div className="ai-fix-status-stack">
                  <div className="ai-fix-status">
                    <span className="ai-spin" aria-hidden="true" />
                    AI is fixing your QTI code…
                  </div>
                  {aiSlow && (
                    <p className="ai-fix-slow-hint">Upgrade for faster response</p>
                  )}
                </div>
              </div>
            )}
          </div>
          <div id="tools" className="x-bar">
            <button id="bParse" className="x-main" title="Ctrl+Enter" disabled={aiFixing}>Preview</button>
            <button
              type="button"
              id="bAiFix"
              className="ai-fix-btn"
              aria-expanded={aiOpen}
              disabled={aiFixing}
              onClick={handleAiButtonClick}
              title="Ask AI to fix or modify this QTI XML"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3Z" />
              </svg>
              AI Fix
            </button>
            <button type="button" id="bClear" className="xml-toolbar-icon" title="Clear" aria-label="Clear" disabled={aiFixing}>
              <Eraser size={18} aria-hidden="true" />
            </button>
            <button type="button" id="bOpen" className="xml-toolbar-icon" title="Open file" aria-label="Open file" disabled={aiFixing}>
              <FolderOpen size={18} aria-hidden="true" />
            </button>
            <input type="file" id="file" accept=".xml,.zip" multiple hidden />
            <CustomSelect
              id="sample"
              ariaLabel="Load a sample"
              placeholder="Load a sample"
              value=""
              options={sampleOptions}
              disabled={aiFixing}
              onChange={name => rendererRef.current?.loadSample(name)}
            />
            <label>
              Time limit <input type="number" id="sec" min={0} max={86400} placeholder="sec" />
            </label>
            <button type="button" id="bDebug" className="xml-toolbar-icon" aria-label="Show debug" title="Show debug" aria-controls="debug">
              <Bug size={18} aria-hidden="true" />
            </button>
            <label className="x-sw">
              <input type="checkbox" role="switch" id="ttsOn" /> TTS
            </label>
          </div>
          {aiOpen && session && (
            <div className="ai-fix-panel" role="region" aria-label="AI Fix instructions">
              <div className="ai-user-bar">
                <span>Signed in as <strong>{session.user.email}</strong></span>
                <span className="ai-count-pill">Today: {dailyUsed}/{FREE_DAILY_LIMIT} (Total: {requestCount})</span>
                <div className="ai-account-actions">
                  <button type="button" className="ai-upgrade-btn" onClick={() => setPricingOpen(true)}>
                    Upgrade
                  </button>
                  <button
                    type="button"
                    className="ai-signout-btn"
                    aria-label="Sign out"
                    title="Sign out"
                    disabled={aiFixing}
                    onClick={() => {
                      void supabase?.auth.signOut()
                      setAiOpen(false)
                    }}
                  >
                    <LogOut size={16} aria-hidden="true" />
                  </button>
                </div>
              </div>
              <label htmlFor="aiFixInput">What would you like to change or fix in this QTI code?</label>
              <textarea
                id="aiFixInput"
                rows={1}
                value={aiPrompt}
                disabled={aiFixing}
                placeholder="e.g., Fix the response processing, change font size of h6 to 16px, or convert to QTI 3.0…"
                onChange={e => setAiPrompt(e.target.value)}
                onKeyDown={e => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault()
                    void runAiFix()
                  } else if (e.key === 'Escape') {
                    setAiOpen(false)
                  }
                }}
              />
              <div className="ai-fix-actions">
                <button type="button" className="x-main" disabled={aiFixing} onClick={() => void runAiFix()}>
                  {aiFixing ? 'Fixing…' : 'Apply AI Fix'}
                </button>
                <button type="button" disabled={aiFixing} onClick={() => setAiOpen(false)}>
                  Cancel
                </button>
              </div>
            </div>
          )}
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
      {fbOpen && (
        <div
          className="fb-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fbTitle"
          onKeyDown={e => { if (e.key === 'Escape') setFbOpen(false) }}
        >
          <form className="fb-modal" onSubmit={e => void submitFeedback(e)}>
            <div className="fb-head">
              <div>
                <h2 id="fbTitle">Any issue you faced?</h2>
                <p className="fb-sub">Tell us to improve</p>
              </div>
            </div>
            <div className="fb-cats" role="group" aria-label="Feedback type">
              <button type="button" className={fbCategory === 'improvement' ? 'is-active' : ''} onClick={() => setFbCategory('improvement')}>
                What can be improved
              </button>
              <button type="button" className={fbCategory === 'feature' ? 'is-active' : ''} onClick={() => setFbCategory('feature')}>
                Add functionality
              </button>
              <button type="button" className={fbCategory === 'bug' ? 'is-active' : ''} onClick={() => setFbCategory('bug')}>
                Not working
              </button>
            </div>
            <textarea
              required
              autoFocus
              value={fbMessage}
              onChange={e => setFbMessage(e.target.value)}
              placeholder="Tell us what can be improved, what functionality you need, or what is not working…"
            />
            <div className="fb-actions">
              <button type="button" onClick={() => setFbOpen(false)}>Maybe later</button>
              <button type="submit" className="x-main" disabled={fbSending || !fbMessage.trim()}>
                {fbSending ? 'Sending…' : 'Send feedback'}
              </button>
            </div>
          </form>
        </div>
      )}
      {authOpen && (
        <div
          className="fb-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="authTitle"
          onKeyDown={e => { if (e.key === 'Escape') setAuthOpen(false) }}
        >
          <div className="fb-modal auth-modal">
            <div className="fb-head">
              <div>
                <h2 id="authTitle">{authMode === 'signup' ? 'Sign up to use AI Fix' : 'Sign in to use AI Fix'}</h2>
                <p className="fb-sub">Free account required to prevent abuse and track your requests.</p>
              </div>
              <button type="button" className="fb-close" aria-label="Close sign up" onClick={() => setAuthOpen(false)}>×</button>
            </div>

            {!isSupabaseConfigured && (
              <p className="auth-err" role="alert">
                Please try again after sometime.
              </p>
            )}

            <button type="button" className="auth-google-btn" disabled={authBusy} onClick={() => void handleGoogleAuth()}>
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.7v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8Z"/>
                <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.8-5H1.2v3.1A12 12 0 0 0 12 24Z"/>
                <path fill="#FBBC05" d="M5.2 14.3A7.2 7.2 0 0 1 4.8 12c0-.8.1-1.6.4-2.3V6.6H1.2A12 12 0 0 0 0 12c0 1.9.5 3.8 1.2 5.4l4-3.1Z"/>
                <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C17.9 1.2 15.2 0 12 0A12 12 0 0 0 1.2 6.6l4 3.1c1-2.9 3.7-4.9 6.8-4.9Z"/>
              </svg>
              Continue with Google
            </button>

            <div className="auth-divider"><span>or with email</span></div>

            <form className="auth-form" onSubmit={e => void handleEmailAuth(e)}>
              <input
                type="email"
                required
                placeholder="Email address"
                value={authEmail}
                onChange={e => setAuthEmail(e.target.value)}
              />
              <input
                type="password"
                required
                minLength={6}
                placeholder="Password (min 6 characters)"
                value={authPassword}
                onChange={e => setAuthPassword(e.target.value)}
              />
              {authErr && <p className="auth-err" role="alert">{authErr}</p>}
              {authMsg && <p className="auth-ok" role="status">{authMsg}</p>}
              <button type="submit" className="x-main" disabled={authBusy}>
                {authBusy ? 'Please wait…' : authMode === 'signup' ? 'Create account' : 'Sign in'}
              </button>
            </form>

            <p className="auth-switch">
              {authMode === 'signup' ? 'Already have an account? ' : 'Need an account? '}
              <button type="button" onClick={() => { setAuthMode(authMode === 'signup' ? 'signin' : 'signup'); setAuthErr(''); setAuthMsg('') }}>
                {authMode === 'signup' ? 'Sign in' : 'Sign up'}
              </button>
            </p>
          </div>
        </div>
      )}
      {pricingOpen && (
        <div
          className="fb-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pricingTitle"
          onKeyDown={e => { if (e.key === 'Escape') setPricingOpen(false) }}
        >
          <div className="fb-modal pricing-modal">
            <div className="fb-head">
              <div>
                <h2 id="pricingTitle">
                  {dailyUsed >= FREE_DAILY_LIMIT ? 'Daily free limit reached (10/10)' : 'Upgrade AI Fix'}
                </h2>
                <p className="fb-sub">
                  Free includes 10 AI fixes/day. Choose a plan for higher daily limits and priority routing.
                </p>
              </div>
              <button type="button" className="fb-close" aria-label="Close pricing" onClick={() => setPricingOpen(false)}>×</button>
            </div>

            <div className={`pricing-tabs ${pricingTab === 'business' ? 'is-business' : ''}`} role="tablist" aria-label="Plan type">
              <button
                type="button"
                role="tab"
                aria-selected={pricingTab === 'individual'}
                className={pricingTab === 'individual' ? 'is-active' : ''}
                onClick={() => setPricingTab('individual')}
              >
                Individual
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={pricingTab === 'business'}
                className={pricingTab === 'business' ? 'is-active' : ''}
                onClick={() => setPricingTab('business')}
              >
                Business (Teams)
              </button>
            </div>

            <div className="pricing-grid">
              {(pricingTab === 'individual' ? INDIVIDUAL_PLANS : BUSINESS_PLANS).map(plan => (
                <div key={plan.name} className={`pricing-card${plan.popular ? ' is-popular' : ''}`}>
                  <div className="pricing-card-head">
                    <h3>{plan.name}</h3>
                    {plan.popular && <span className="pricing-badge">Recommended</span>}
                  </div>
                  <div className="pricing-price">
                    <strong>{plan.price}</strong>
                    <span>{plan.unit}</span>
                  </div>
                  <div className="pricing-limit">{plan.limit}</div>
                  <p className="pricing-note">{plan.note}</p>
                  <button
                    type="button"
                    className={plan.popular ? 'x-main' : ''}
                    onClick={() => {
                      setPricingOpen(false)
                      showToast(`Selected ${plan.name} (${plan.price}${plan.unit}). Checkout coming soon!`)
                    }}
                  >
                    Choose {plan.name}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
