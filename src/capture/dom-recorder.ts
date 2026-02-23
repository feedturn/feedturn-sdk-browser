// DOM recorder using rrweb for session replay
// rrweb is lazy-loaded to avoid increasing SDK bundle size when not needed

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type EventWithTime = any

export class DomRecorder {
  private events: EventWithTime[] = []
  private maxDurationMs = 30_000
  private stopFn: (() => void) | null = null
  private _rrweb: { record: (opts: Record<string, unknown>) => () => void } | null = null

  async start() {
    try {
      // Dynamic import — tree-shaken when not used
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      // @ts-ignore
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
      const rrweb = await import(/* @vite-ignore */ 'rrweb')
      this._rrweb = rrweb as unknown as typeof this._rrweb

      this.stopFn = rrweb.record({
        emit: (event: EventWithTime) => {
          const now = Date.now()
          this.events.push(event)
          // Keep only last 30 seconds
          this.events = this.events.filter((e) => now - e.timestamp < this.maxDurationMs)
        },
        maskAllInputs: true,
        maskTextSelector: '[data-private]',
      })
    } catch {
      // rrweb not installed — DOM recording disabled
    }
  }

  flush(): EventWithTime[] {
    return [...this.events]
  }

  stop() {
    this.stopFn?.()
    this.stopFn = null
  }
}
