export interface FeedbackSDKConfig {
  /** API key for the project */
  apiKey: string
  /** API endpoint (defaults to Feedsense production) */
  apiUrl?: string
  /** Button position on the page */
  position?: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left'
  /** Primary color for the widget UI */
  primaryColor?: string
  /** Capture console logs automatically */
  captureConsoleLogs?: boolean
  /** Capture DOM events (clicks, navigation) */
  captureDomEvents?: boolean
  /** Screenshot enabled by default */
  screenshotEnabled?: boolean
  /** Widget trigger label */
  triggerLabel?: string
  /** Locale */
  locale?: 'en' | 'fr'
}

export interface BehavioralSignal {
  type: 'click' | 'navigation' | 'error' | 'rage_click' | 'dead_click' | 'hesitation' | 'form_abandon' | 'silent_error' | 'nav_loop' | 'erratic_scroll'
  target?: string
  value?: string
  timestamp: number
  url: string
  metadata?: Record<string, unknown>
}

export interface BehavioralCaptureConfig {
  /** Callback fired when an actionable signal is detected (rage_click, hesitation, form_abandon, silent_error, nav_loop, erratic_scroll) */
  onSignalDetected?: (signal: BehavioralSignal) => void
  /** Idle duration in ms before a hesitation signal fires. 0 = disabled. */
  hesitationMs?: number
  /** Inactivity duration in ms on a dirty form before form_abandon fires. 0 = disabled. */
  formAbandonMs?: number
  /** Enable silent error detection (unhandledrejection, window.onerror). */
  detectSilentErrors?: boolean
  /** Enable navigation loop detection. */
  detectNavLoops?: boolean
  /** Enable erratic scroll detection. */
  detectErraticScroll?: boolean
  /** Enable DOM session recording (requires rrweb). */
  domRecording?: boolean
}

export interface SdkRemoteConfig {
  theme?: { primaryColor?: string; position?: string }
  triggers?: {
    rage_click?: { enabled: boolean; threshold: number; windowMs: number }
    hesitation?: { enabled: boolean; thresholdMs: number }
    form_abandon?: { enabled: boolean; inactivityMs: number }
  }
  mask?: string[]
  updatedAt?: string
}

export interface ConsoleLogEntry {
  level: 'log' | 'warn' | 'error' | 'info'
  args: unknown[]
  timestamp: number
}

export interface FeedbackPayload {
  apiKey: string
  type: 'bug' | 'feature_request' | 'improvement' | 'question' | 'other'
  severity: 'critical' | 'high' | 'medium' | 'low'
  title: string
  description: string
  pageUrl: string
  userAgent: string
  screenWidth: number
  screenHeight: number
  browserName: string
  browserVersion: string
  osName: string
  viewportWidth: number
  viewportHeight: number
  consoleLogs: ConsoleLogEntry[]
  domEvents: BehavioralSignal[]
  screenshotDataUrl?: string
}
