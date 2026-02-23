export interface ErraticScrollPayload {
  reversals: number
  durationMs: number
}

export class ErraticScrollDetector {
  private scrollHistory: Array<{ y: number; time: number }> = []
  private reversalCount = 0
  private lastDirection: 'up' | 'down' | null = null
  private windowMs = 5000
  private minReversals = 5
  private fn: EventListener | null = null

  constructor(
    private readonly onDetected: (payload: ErraticScrollPayload) => void,
    config?: { windowMs?: number; minReversals?: number },
  ) {
    if (config?.windowMs) this.windowMs = config.windowMs
    if (config?.minReversals) this.minReversals = config.minReversals
  }

  attach() {
    this.fn = () => this.onScroll()
    window.addEventListener('scroll', this.fn, { passive: true })
  }

  detach() {
    if (this.fn) {
      window.removeEventListener('scroll', this.fn)
      this.fn = null
    }
    this.scrollHistory = []
    this.reversalCount = 0
    this.lastDirection = null
  }

  private onScroll() {
    const now = Date.now()
    const currentY = window.scrollY

    const prev = this.scrollHistory[this.scrollHistory.length - 1]
    if (!prev) {
      this.scrollHistory.push({ y: currentY, time: now })
      return
    }

    const direction = currentY > prev.y ? 'down' : 'up'
    if (this.lastDirection && direction !== this.lastDirection) {
      this.reversalCount++
    }
    this.lastDirection = direction

    this.scrollHistory.push({ y: currentY, time: now })

    // Keep only events within the time window
    const cutoff = now - this.windowMs
    this.scrollHistory = this.scrollHistory.filter((s) => s.time >= cutoff)

    if (this.reversalCount >= this.minReversals) {
      const durationMs = now - this.scrollHistory[0]!.time
      this.onDetected({ reversals: this.reversalCount, durationMs })
      // Reset after detection
      this.reversalCount = 0
      this.scrollHistory = []
      this.lastDirection = null
    }
  }
}
