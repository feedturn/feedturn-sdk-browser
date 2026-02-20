import type { FeedbackSDKConfig } from './types'
import { BehavioralCapture } from './capture'
import { submitFeedback } from './transport'
import { FeedbackWidget } from './widget'
import { captureScreenshot } from './screenshot'

const DEFAULT_CONFIG: Required<Omit<FeedbackSDKConfig, 'apiKey'>> = {
  apiUrl: 'https://api.feedsense.io',
  position: 'bottom-right',
  primaryColor: '#6366f1',
  captureConsoleLogs: true,
  captureDomEvents: true,
  screenshotEnabled: true,
  triggerLabel: 'Feedback',
  locale: 'en',
}

export class Feedsense {
  private readonly config: Required<FeedbackSDKConfig>
  private readonly capture: BehavioralCapture
  private widget: FeedbackWidget | null = null

  constructor(config: FeedbackSDKConfig) {
    this.config = { ...DEFAULT_CONFIG, ...config }
    this.capture = new BehavioralCapture(
      this.config.captureConsoleLogs,
      this.config.captureDomEvents,
    )
  }

  init() {
    if (typeof window === 'undefined') return this // SSR guard

    this.capture.start()

    this.widget = new FeedbackWidget(
      this.config,
      this.handleSubmit.bind(this),
    )
    this.widget.render()

    return this
  }

  destroy() {
    this.capture.stop()
    this.widget?.destroy()
    this.widget = null
  }

  private async handleSubmit(
    type: string,
    severity: string,
    title: string,
    description: string,
    includeScreenshot: boolean,
  ) {
    const ua = navigator.userAgent
    const browserInfo = parseBrowser(ua)

    let screenshotDataUrl: string | undefined
    if (includeScreenshot && this.config.screenshotEnabled) {
      screenshotDataUrl = (await captureScreenshot()) ?? undefined
    }

    const result = await submitFeedback(this.config.apiUrl, {
      apiKey: this.config.apiKey,
      type: type as never,
      severity: severity as never,
      title,
      description,
      pageUrl: location.href,
      userAgent: ua,
      screenWidth: screen.width,
      screenHeight: screen.height,
      browserName: browserInfo.name,
      browserVersion: browserInfo.version,
      osName: browserInfo.os,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      consoleLogs: this.capture.getConsoleLogs(),
      domEvents: this.capture.getSignals(),
      screenshotDataUrl,
    })

    return result
  }
}

function parseBrowser(ua: string): { name: string; version: string; os: string } {
  let name = 'Unknown'
  let version = ''
  let os = 'Unknown'

  if (ua.includes('Firefox/')) { name = 'Firefox'; version = ua.split('Firefox/')[1]?.split(' ')[0] ?? '' }
  else if (ua.includes('Edg/')) { name = 'Edge'; version = ua.split('Edg/')[1]?.split(' ')[0] ?? '' }
  else if (ua.includes('Chrome/')) { name = 'Chrome'; version = ua.split('Chrome/')[1]?.split(' ')[0] ?? '' }
  else if (ua.includes('Safari/') && ua.includes('Version/')) { name = 'Safari'; version = ua.split('Version/')[1]?.split(' ')[0] ?? '' }

  if (ua.includes('Windows')) os = 'Windows'
  else if (ua.includes('Mac OS X')) os = 'macOS'
  else if (ua.includes('Linux')) os = 'Linux'
  else if (ua.includes('Android')) os = 'Android'
  else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS'

  return { name, version, os }
}

// Auto-init support via data attribute
if (typeof window !== 'undefined') {
  const scriptTag = document.currentScript as HTMLScriptElement | null
  const apiKey = scriptTag?.dataset['apiKey']
  if (apiKey) {
    window.addEventListener('DOMContentLoaded', () => {
      new Feedsense({ apiKey }).init()
    })
  }
}

export type { FeedbackSDKConfig }
