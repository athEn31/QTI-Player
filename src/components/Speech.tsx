import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

export type Voice = 'off' | 'basic' | 'neural'
type Ready = (clips: string[]) => void

// A session exists only while speech is enabled for the current item.
function session(voice: Voice, report: (status: string) => void) {
  let worker: Worker | undefined
  const cache = new Map<string, string[]>()
  const waiting = new Map<string, Set<Ready>>()
  let current: HTMLAudioElement | undefined
  let reset: (() => void) | undefined
  let failed = false
  function stop() {
    current?.pause()
    current = undefined
    reset?.()
    reset = undefined
  }
  function failure() {
    failed = true
    worker?.terminate()
    report(voice === 'neural' ? 'Neural voice unavailable. Try Basic.' : 'Audio unavailable. Try switching voices.')
  }
  function start() {
    const worker = new Worker(new URL('../utils/speech.worker.ts', import.meta.url), { type: 'module' })
    worker.onerror = failure
    worker.onmessage = ({ data }) => {
      if (data.error || !data.clips?.length) return failure()
      const urls = data.clips.map((clip: Blob) => URL.createObjectURL(clip))
      cache.set(data.text, urls)
      waiting.get(data.text)?.forEach(fn => fn(urls))
      waiting.delete(data.text)
      if (!failed) report(waiting.size ? 'Preparing audio…' : '')
    }
    return worker
  }
  return {
    request(text: string, ready: Ready) {
      const urls = cache.get(text)
      if (urls) ready(urls)
      else if (!failed) {
        if (!waiting.has(text)) {
          waiting.set(text, new Set())
          report(voice === 'neural' && !cache.size ? 'Loading neural voice…' : 'Preparing audio…')
          worker ??= start()
          worker.postMessage({ text, voice })
        }
        waiting.get(text)!.add(ready)
      }
      return () => { waiting.get(text)?.delete(ready) }
    },
    play(urls: string[], done: () => void) {
      stop()
      reset = done
      const audio = new Audio()
      current = audio
      let index = 0
      function next() {
        if (current !== audio) return
        if (index === urls.length) return stop()
        audio.src = urls[index++]
        audio.play().catch(() => {
          if (current === audio) { stop(); report('Cannot play audio. Try again.') }
        })
      }
      audio.onended = next
      next()
    },
    stop,
    dispose() {
      stop()
      worker?.terminate()
      cache.forEach(urls => urls.forEach(url => URL.revokeObjectURL(url)))
      worker = undefined
      failed = false
      cache.clear()
      waiting.clear()
      report('')
    },
  }
}

const Reader = createContext<ReturnType<typeof session> | null>(null)

export function SpeechProvider({ voice, report, children }: {
  voice: Voice, report: (value: string) => void, children: ReactNode
}) {
  const reader = useMemo(() => voice === 'off' ? null : session(voice, report), [voice, report])
  useEffect(() => () => reader?.dispose(), [reader])
  return <Reader.Provider value={reader}>{children}</Reader.Provider>
}

export function Speak({ text }: { text: string }) {
  const reader = useContext(Reader)
  const [ready, setReady] = useState<{ reader: typeof reader, text: string, clips: string[] }>()
  const [playing, setPlaying] = useState(false)
  useEffect(() => reader?.request(text, clips => setReady({ reader, text, clips })), [reader, text])
  if (!reader || ready?.reader !== reader || ready.text !== text) return null
  const { clips } = ready
  const label = (playing ? 'Stop reading ' : 'Read aloud ') + text.slice(0, 90)
  return <button type="button" className="qti-speak" aria-label={label} title={label}
    onKeyDown={event => event.stopPropagation()}
    onClick={event => {
      event.preventDefault()
      event.stopPropagation()
      if (playing) return reader.stop()
      reader.play(clips, () => setPlaying(false))
      setPlaying(true)
    }}>
    <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
      {playing ? <rect x="5" y="5" width="14" height="14" rx="2"/> :
        <><path d="M3 9h4l5-4v14l-5-4H3z"/><path d="M15 8q4 4 0 8m3-11q7 7 0 14" stroke="currentColor" strokeWidth="2" fill="none"/></>}
    </svg>
  </button>
}
