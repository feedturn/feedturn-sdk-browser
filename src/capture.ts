import type { BehavioralSignal, ConsoleLogEntry, BehavioralCaptureConfig } from './types'
import { SilentErrorDetector } from './detectors/silent-error'
import { NavLoopDetector } from './detectors/nav-loop'
import { ErraticScrollDetector } from './detectors/erratic-scroll'
import { DomRecorder } from './capture/dom-recorder'

const MAX_CONSOLE_ENTRIES = 50
const MAX_DOM_EVENTS = 100

export class BehavioralCapture {
  private signals: BehavioralSignal[] = []
  private consoleLogs: ConsoleLogEntry[] = []
  private readonly origConsole: { [k: string]: (...args: unknown[]) => void } = {}
  private readonly listeners: Array<{ type: string; fn: EventListener }> = []
  private clickTimestamps: number[] = []

  // Hesitation detection
  private hesitationTimer: ReturnType<typeof setTimeout> | null = null
  private hesitationFired = false

  // Form abandon detection
  private formAbandonTimer: ReturnType<typeof setTimeout> | null = null
  private formDirty = false
  private formAbandonFired = false

  // Phase 2 detectors
  private silentErrorDetector: SilentErrorDetector | null = null
  private navLoopDetector: NavLoopDetector | null = null
  private erraticScrollDetector: ErraticScrollDetector | null = null
  private domRecorder: DomRecorder | null = null

  constructor(
    private readonly captureConsole: boolean,
    private readonly captureDom: boolean,
    private readonly config: BehavioralCaptureConfig = {},
  ) {}

  start() {
    if (this.captureConsole) this.interceptConsole()
    if (this.captureDom) {
      this.attachDomListeners()
      if (this.config.hesitationMs) this.startHesitationTimer()
      if (this.config.formAbandonMs) this.attachFormListeners()

      // Phase 2 advanced detectors
      if (this.config.detectSilentErrors) {
        this.silentErrorDetector = new SilentErrorDetector((payload) => {
          const signal: BehavioralSignal = {
            type: 'silent_error',
            timestamp: Date.now(),
            url: location.href,
            metadata: payload,
          }
          this.signals.push(signal)
          this.config.onSignalDetected?.(signal)
        })
        this.silentErrorDetector.attach()
      }

      if (this.config.detectNavLoops) {
        this.navLoopDetector = new NavLoopDetector((payload) => {
          const signal: BehavioralSignal = {
            type: 'nav_loop',
            timestamp: Date.now(),
            url: location.href,
            metadata: payload,
          }
          this.signals.push(signal)
          this.config.onSignalDetected?.(signal)
        })
        this.navLoopDetector.attach()
      }

      if (this.config.detectErraticScroll) {
        this.erraticScrollDetector = new ErraticScrollDetector((payload) => {
          const signal: BehavioralSignal = {
            type: 'erratic_scroll',
            timestamp: Date.now(),
            url: location.href,
            metadata: payload,
          }
          this.signals.push(signal)
          this.config.onSignalDetected?.(signal)
        })
        this.erraticScrollDetector.attach()
      }

      if (this.config.domRecording) {
        this.domRecorder = new DomRecorder()
        void this.domRecorder.start()
      }
    }
  }

  stop() {
    this.restoreConsole()
    this.detachDomListeners()
    this.clearHesitationTimer()
    this.clearFormAbandonTimer()
    this.silentErrorDetector?.detach()
    this.navLoopDetector?.detach()
    this.erraticScrollDetector?.detach()
    this.domRecorder?.stop()
  }

  getDomReplay() {
    return this.domRecorder?.flush() ?? []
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

  private attachFormListeners() {
    const inputFn: EventListener = (e) => {
      const target = e.target as HTMLElement
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName ?? '')) {
        this.formDirty = true
        this.resetFormAbandonTimer()
      }
    }
    const submitFn: EventListener = () => {
      this.formDirty = false
      this.formAbandonFired = false
      this.clearFormAbandonTimer()
    }

    document.addEventListener('input', inputFn, { passive: true })
    document.addEventListener('submit', submitFn, { passive: true })

    this.listeners.push(
      { type: 'input', fn: inputFn },
      { type: 'submit', fn: submitFn },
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

    // Any click resets the hesitation timer
    this.resetHesitationTimer()

    // Detect rage click: 3+ clicks within 1 second on same area
    this.clickTimestamps = this.clickTimestamps.filter((t) => now - t < 1000)
    this.clickTimestamps.push(now)
    const type: BehavioralSignal['type'] = this.clickTimestamps.length >= 3 ? 'rage_click' : 'click'

    const signal: BehavioralSignal = { type, target: selector, timestamp: now, url: location.href }
    this.signals.push(signal)

    if (type === 'rage_click') {
      // Reset click buffer so rapid subsequent clicks don't re-fire rage_click immediately
      this.clickTimestamps = []
      this.config.onSignalDetected?.(signal)
    }
  }

  private onNavigation() {
    if (this.signals.length >= MAX_DOM_EVENTS) return
    this.signals.push({ type: 'navigation', url: location.href, timestamp: Date.now() })
  }

  // ── Hesitation detection ──────────────────────────────────────────────

  private startHesitationTimer() {
    this.clearHesitationTimer()
    this.hesitationTimer = setTimeout(() => {
      if (this.hesitationFired) return
      this.hesitationFired = true
      const signal: BehavioralSignal = { type: 'hesitation', url: location.href, timestamp: Date.now() }
      if (this.signals.length < MAX_DOM_EVENTS) this.signals.push(signal)
      this.config.onSignalDetected?.(signal)
    }, this.config.hesitationMs!)
  }

  private resetHesitationTimer() {
    if (!this.config.hesitationMs || this.hesitationFired) return
    this.startHesitationTimer()
  }

  private clearHesitationTimer() {
    if (this.hesitationTimer !== null) {
      clearTimeout(this.hesitationTimer)
      this.hesitationTimer = null
    }
  }

  // ── Form abandon detection ────────────────────────────────────────────

  private resetFormAbandonTimer() {
    if (!this.config.formAbandonMs || this.formAbandonFired) return
    this.clearFormAbandonTimer()
    this.formAbandonTimer = setTimeout(() => {
      if (!this.formDirty || this.formAbandonFired) return
      this.formAbandonFired = true
      const signal: BehavioralSignal = { type: 'form_abandon', url: location.href, timestamp: Date.now() }
      if (this.signals.length < MAX_DOM_EVENTS) this.signals.push(signal)
      this.config.onSignalDetected?.(signal)
    }, this.config.formAbandonMs!)
  }

  private clearFormAbandonTimer() {
    if (this.formAbandonTimer !== null) {
      clearTimeout(this.formAbandonTimer)
      this.formAbandonTimer = null
    }
  }

  private getSelector(el: Element): string {
    if (el.id) return `#${el.id}`
    const tag = el.tagName.toLowerCase()
    const cls = Array.from(el.classList).slice(0, 2).join('.')
    return cls ? `${tag}.${cls}` : tag
  }
}
