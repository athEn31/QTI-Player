import { createElement, Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { attributesToProps } from 'html-react-parser'
import { Speak } from './Speech'
import controls from './InteractionControls.css?inline'

const kind = (el: Element) => el.localName.replace(/^qti-/, '').replaceAll('-', '').toLowerCase()
const ignored = new Set(['script', 'iframe', 'frame', 'embed', 'meta', 'base', 'link', 'style', 'stylesheet', 'noscript'])
const blocks = new Set(['p','div','ul','ol','li','h1','h2','h3','h4','h5','h6','td','th','br','pre','blockquote','section','figure','figcaption','prompt','simplechoice','inlinechoice','hottextchoice','simpleassociablechoice'])
type Reading = { offset: number, text: string }

// Segment a whole run, so inline formatting never splits a sentence in two.
function readings(root: Element) {
  const result = new Map<Node, Reading[]>()
  const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('en', { granularity: 'sentence' }) : null
  let run = ''
  let parts: { node: Node, start: number }[] = []
  function flush() {
    const sentences = segmenter ? Array.from(segmenter.segment(run)) :
      Array.from(run.matchAll(/[^.!?]+[.!?]*\s*/g), m => ({ index: m.index!, segment: m[0] }))
    for (const { index, segment } of sentences) {
      const text = segment.replace(/\s+/g, ' ').trim()
      if (!/[\p{L}\p{N}]/u.test(text)) continue
      const end = index + segment.trimEnd().length
      const last = [...parts].reverse().find(part => part.start < end)
      if (!last) continue
      const list = result.get(last.node) || []
      list.push({ text, offset: end - last.start })
      result.set(last.node, list)
    }
    parts = []
    run = ''
  }
  function walk(node: Node) {
    if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE) {
      parts.push({ node, start: run.length })
      run += node.nodeValue
      return
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return
    const el = node as Element
    const name = kind(el)
    if (ignored.has(name) || el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true' ||
        /^(off|false)$/i.test(el.getAttribute('data-tts') || '') ||
        /(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(el.getAttribute('style') || '')) return
    const labelledBy = el.getAttribute('aria-labelledby')?.trim().split(/\s+/)
      .map(id => el.ownerDocument.getElementById(id)?.textContent).join(' ').trim()
    const label = labelledBy || el.getAttribute('aria-label')?.trim() || el.getAttribute('alt')?.trim() || el.getAttribute('alttext')?.trim()
    if (label || ['img','svg','math','object'].includes(name)) {
      const text = label || (name === 'math' || name === 'object' ? el.textContent?.trim() : '')
      if (text) result.set(el, [{ offset: 0, text }])
      return
    }
    const block = blocks.has(name) || name.endsWith('interaction')
    if (block) flush()
    el.childNodes.forEach(walk)
    if (block) flush()
  }
  walk(root)
  flush()
  return result
}

// Convert TeX to native MathML without injecting the host's fonts or CSS.
function Formula({ source }: { source: string }) {
  const [math, setMath] = useState('')
  useEffect(() => {
    let disposed = false
    const script = document.getElementById('MathJax-script')
    const convert = async () => {
      const mathJax = (window as Window & { MathJax?: {
        startup?: { promise: Promise<void> }
        tex2mmlPromise?: (tex: string, options: { display: boolean }) => Promise<string>
      } }).MathJax
      try {
        await mathJax?.startup?.promise
        const display = source.startsWith('$$') || source.startsWith('\\[')
        const size = display || source.startsWith('\\(') ? 2 : 1
        const value = await mathJax?.tex2mmlPromise?.(source.slice(size, -size), { display })
        if (!disposed && value) setMath(value)
      } catch { /* Leave the original expression visible. */ }
    }
    script?.addEventListener('load', convert)
    void convert()
    return () => { disposed = true; script?.removeEventListener('load', convert) }
  }, [source])
  return math ? <span dangerouslySetInnerHTML={{ __html: math }}/> : <>{source}</>
}

function formatted(value: string) {
  if (!/[$\\]/.test(value)) return value
  return value.split(/(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$[^\n$]+\$)/g)
    .map((part, i) => i % 2 ? <Formula key={i + part} source={part}/> : part)
}

interface FrameProps {
  root: Element
  styles: string[]
  stylesheets?: string[]
  title: string
  enabled: boolean
  interaction?: (el: Element, children: ReactNode, name: string, attrs: Record<string, string>) => ReactNode
}

export default function ItemFrame({ root, styles, stylesheets, title, enabled, interaction }: FrameProps) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [doc, setDoc] = useState<Document | null>(null)
  const speech = useMemo(() => enabled ? readings(root) : new Map<Node, Reading[]>(), [root, enabled])
  useLayoutEffect(() => {
    if (!doc || !frame.current) return
    const iframe = frame.current
    const resize = () => {
      const height = Math.ceil(doc.body.getBoundingClientRect().height)
      iframe.style.height = Math.max(1, height) + 'px'
    }
    const observer = new ResizeObserver(resize)
    observer.observe(doc.body)
    resize()
    const preventNavigation = (event: Event) => {
      if ((event.target as Element).closest('a')) event.preventDefault()
    }
    doc.addEventListener('click', preventNavigation)
    return () => { observer.disconnect(); doc.removeEventListener('click', preventNavigation) }
  }, [doc])

  function render(node: Node, key: number): ReactNode {
    const lines = speech.get(node)
    if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE) {
      const value = node.nodeValue || ''
      if (!lines) return formatted(value)
      let start = 0
      const pieces = lines.map(({ offset, text }) => {
        const piece = value.slice(start, offset)
        start = offset
        return <Fragment key={offset}>{formatted(piece)}<Speak text={text}/></Fragment>
      })
      return <Fragment key={key}>{pieces}{formatted(value.slice(start))}</Fragment>
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return null
    const el = node as Element
    const name = kind(el)
    if (ignored.has(name)) return null
    const attrs = Object.fromEntries(Array.from(el.attributes)
      .filter(a => !/^(?:on|xmlns|srcdoc|dangerouslysetinnerhtml|ref$|key$)/i.test(a.name))
      .map(a => [a.name, a.value]))
    const tag = el.namespaceURI === 'http://www.w3.org/2000/svg' ? el.localName : el.localName.toLowerCase()
    const props = attributesToProps(attrs, tag)
    if (tag.includes('-') && attrs.class) {
      props.class = attrs.class
      delete props.className
    }
    // Preserve authored CSS declarations (including !important) verbatim.
    if (attrs.style) {
      delete props.style
      Object.assign(props, { ref: (target: Element | null) => {
        if (target && target.getAttribute('style') !== attrs.style) target.setAttribute('style', attrs.style)
      } })
    }
    const children = el.childNodes.length ? Array.from(el.childNodes, render) : undefined
    const control = interaction?.(el, children, name, attrs)
    let content: ReactNode
    if (name === 'object' && attrs.type?.startsWith('image/')) {
      content = <img {...props} src={attrs.data} alt={attrs.alt ?? el.textContent ?? ''} />
    } else if (control !== undefined) {
      content = createElement(tag, props, control)
    } else {
      content = createElement(tag, props, children)
    }
    // A native select cannot contain buttons. Keep each option's audio alongside it.
    const extras: string[] = []
    if (enabled && control !== undefined && ['inlinechoiceinteraction','hotspotinteraction','drawinginteraction'].includes(name)) {
      const collect = (part: Node) => {
        speech.get(part)?.forEach(line => extras.push(line.text))
        part.childNodes.forEach(collect)
      }
      Array.from(el.children).filter(child => kind(child) !== 'prompt').forEach(collect)
    }
    return <Fragment key={key}>{content}{extras.map((text, i) => <Speak key={'extra'+i} text={text}/>)}{lines?.map(({ text }, i) => <Speak key={i} text={text}/>)}</Fragment>
  }

  return <>
    <iframe ref={frame} title={title} className="item-document" sandbox="allow-same-origin"
      referrerPolicy="no-referrer" onLoad={e => setDoc(e.currentTarget.contentDocument)}
      srcDoc={`<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="script-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'"></head><body></body></html>`} />
    {doc && createPortal(<>
      <style>{controls}</style>
      {stylesheets?.map(href => <link key={href} rel="stylesheet" href={href}/>)}
      {styles.map((style, i) => <style key={i}>{style}</style>)}
    </>, doc.head)}
    {doc && createPortal(render(root, 0), doc.body)}
  </>
}
