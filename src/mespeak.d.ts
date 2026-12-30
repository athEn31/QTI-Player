declare module 'mespeak' {
  const engine: {
    loadConfig(config: object): void
    loadVoice(voice: object): void
    speak(text: string, options: object): ArrayBuffer
  }
  export default engine
}
