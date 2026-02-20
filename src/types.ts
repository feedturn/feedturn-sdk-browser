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
  type: 'click' | 'navigation' | 'error' | 'rage_click' | 'dead_click'
  target?: string
  value?: string
  timestamp: number
  url: string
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
