// The model is downloaded only if the neural voice is requested.
// Text and audio stay in the browser.
import type { KokoroTTS } from 'kokoro-js'

let neural: KokoroTTS | undefined
let basic: { speak: (text: string, options: object) => ArrayBuffer } | undefined

async function synthesize(text: string, voice: string) {
  if (voice === 'neural') {
    if (!neural) {
      const { KokoroTTS } = await import('kokoro-js')
      const { env } = await import('@huggingface/transformers')
      // Use the runtime bundled with the app instead of a second CDN.
      const wasm = env.backends.onnx.wasm
      if (wasm) {
        wasm.numThreads = 1
        wasm.wasmPaths = {
          mjs: new URL('../../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.mjs', import.meta.url).href,
          wasm: new URL('../../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.wasm', import.meta.url).href,
        }
      }
      neural = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
        dtype: 'q8', device: 'wasm',
      })
    }
    return (await neural.generate(text, { voice: 'af_heart' })).toBlob()
  }
  if (!basic) {
    const { default: engine } = await import('mespeak')
    const config = await import('mespeak/src/mespeak_config.json')
    const english = await import('mespeak/voices/en/en-us.json')
    engine.loadConfig(config.default)
    engine.loadVoice(english.default)
    basic = engine
  }
  const wav = basic.speak(text, { rawdata: 'arraybuffer', speed: 155 })
  if (!wav?.byteLength) throw new Error('Empty speech')
  return new Blob([wav], { type: 'audio/wav' })
}

// Serialize inference to keep peak memory low and avoid overlapping engine calls.
let queue = Promise.resolve()
self.onmessage = ({ data: { text, voice } }) => {
  queue = queue.then(async () => {
    try {
      const clips: Blob[] = []
      for (const part of text.match(/.{1,220}(?:\s+|$)|.{1,220}/gu) || []) {
        if (part.trim()) clips.push(await synthesize(part.trim(), voice))
      }
      self.postMessage({ text, clips })
    } catch {
      self.postMessage({ text, error: true })
    }
  })
}
