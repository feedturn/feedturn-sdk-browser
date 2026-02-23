export interface SilentErrorPayload {
  message: string
  stack?: string
  type: 'unhandledrejection' | 'error'
  filename?: string
  lineno?: number
  colno?: number
}

export class SilentErrorDetector {
  private readonly listeners: Array<{ event: string; fn: EventListener }> = []

  constructor(private readonly onDetected: (payload: SilentErrorPayload) => void) {}

  attach() {
    const rejectionFn = (event: PromiseRejectionEvent) => {
      this.onDetected({
        message: (event.reason as Error)?.message ?? String(event.reason),
        stack: (event.reason as Error)?.stack,
        type: 'unhandledrejection',
      })
    }

    const errorFn = (event: ErrorEvent) => {
      if (!event.error) return // network errors without stack
      this.onDetected({
        message: event.message,
        stack: (event.error as Error)?.stack,
        type: 'error',
        filename: event.filename,
        lineno: event.lineno,
        colno: event.colno,
      })
    }

    window.addEventListener('unhandledrejection', rejectionFn as EventListener)
    window.addEventListener('error', errorFn as EventListener)

    this.listeners.push(
      { event: 'unhandledrejection', fn: rejectionFn as EventListener },
      { event: 'error', fn: errorFn as EventListener },
    )
  }

  detach() {
    for (const { event, fn } of this.listeners) {
      window.removeEventListener(event, fn)
    }
    this.listeners.length = 0
  }
}
