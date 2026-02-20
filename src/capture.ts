import type { BehavioralSignal, ConsoleLogEntry } from './types'

const MAX_CONSOLE_ENTRIES = 50
const MAX_DOM_EVENTS = 100

export class BehavioralCapture {
  private signals: BehavioralSignal[] = []
  private consoleLogs: ConsoleLogEntry[] = []
  private readonly origConsole: { [k: string]: (...args: unknown[]) => void } = {}
  private readonly listeners: Array<{ type: string; fn: EventListener }> = []
  private clickTimestamps: number[] = []

  constructor(
    private readonly captureConsole: boolean,
    private readonly captureDom: boolean,
  ) {}

  start() {
    if (this.captureConsole) this.interceptConsole()
    if (this.captureDom) this.attachDomListeners()
  }

  stop() {
    this.restoreConsole()
    this.detachDomListeners()
  }

  getSignals(): BehavioralSignal[] {
    return [...this.signals]
  }

  getConsoleLogs(): ConsoleLogEntry[] {
    return [...this.consoleLogs]
  }

  private interceptConsole() {
    const levels = ['log', 'warn', 'error', 'info'] as const
    for (const level of levels) {
      this.origConsole[level] = console[level].bind(console)
      console[level] = (...args: unknown[]) => {
        this.origConsole[level]?.(...args)
        if (this.consoleLogs.length < MAX_CONSOLE_ENTRIES) {
          this.consoleLogs.push({ level, args, timestamp: Date.now() })
        }
      }
    }
  }

  private restoreConsole() {
    for (const [level, fn] of Object.entries(this.origConsole)) {
      (console as Record<string, unknown>)[level] = fn
    }
  }

  private attachDomListeners() {
    const clickFn: EventListener = (e) => this.onDocumentClick(e as MouseEvent)
    const navFn: EventListener = () => this.onNavigation()

    document.addEventListener('click', clickFn, { passive: true })
    window.addEventListener('popstate', navFn, { passive: true })

    this.listeners.push(
      { type: 'click', fn: clickFn },
      { type: 'popstate', fn: navFn },
    )
  }

  private detachDomListeners() {
    for (const { type, fn } of this.listeners) {
      if (type === 'popstate') window.removeEventListener(type, fn)
      else document.removeEventListener(type, fn)
    }
    this.listeners.length = 0
  }

  private onDocumentClick(e: MouseEvent) {
    if (this.signals.length >= MAX_DOM_EVENTS) return

    const target = e.target as Element
    const selector = this.getSelector(target)
    const now = Date.now()

    // Detect rage click: 3+ clicks within 1 second on same area
    this.clickTimestamps = this.clickTimestamps.filter((t) => now - t < 1000)
    this.clickTimestamps.push(now)
    const type: BehavioralSignal['type'] = this.clickTimestamps.length >= 3 ? 'rage_click' : 'click'

    this.signals.push({ type, target: selector, timestamp: now, url: location.href })
  }

  private onNavigation() {
    if (this.signals.length >= MAX_DOM_EVENTS) return
    this.signals.push({ type: 'navigation', url: location.href, timestamp: Date.now() })
  }

  private getSelector(el: Element): string {
    if (el.id) return `#${el.id}`
    const tag = el.tagName.toLowerCase()
    const cls = Array.from(el.classList).slice(0, 2).join('.')
    return cls ? `${tag}.${cls}` : tag
  }
}
