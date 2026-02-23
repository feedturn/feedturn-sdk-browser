export interface NavLoopPayload {
  url: string
  occurrences: number
}

export class NavLoopDetector {
  private history: Array<{ url: string; time: number }> = []
  private observer: PerformanceObserver | null = null

  constructor(
    private readonly onDetected: (payload: NavLoopPayload) => void,
    private readonly config = { windowMs: 120_000, minLoops: 3 },
  ) {}

  attach() {
    if (typeof PerformanceObserver === 'undefined') return

    this.observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (entry.entryType !== 'navigation') continue
        const now = Date.now()
        this.history = this.history.filter((h) => now - h.time < this.config.windowMs)
        this.history.push({ url: location.href, time: now })

        const occurrences = this.history.filter((h) => h.url === location.href).length
        if (occurrences >= this.config.minLoops) {
          this.history = []
          this.onDetected({ url: location.href, occurrences })
        }
      }
    })

    try {
      this.observer.observe({ type: 'navigation', buffered: true })
    } catch {
      // Some environments don't support navigation type
    }
  }

  detach() {
    this.observer?.disconnect()
    this.observer = null
    this.history = []
  }
}
