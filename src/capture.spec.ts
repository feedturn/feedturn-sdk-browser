import { describe, it, expect, vi, beforeEach, afterEach, beforeAll, afterAll } from 'vitest'
import { BehavioralCapture } from './capture'
import type { BehavioralSignal } from './types'
import { captureScreenshot } from './screenshot'

// jsdom environment is set via vitest.config.ts

// jsdom doesn't implement canvas.getContext('2d') — mock it so screenshot tests work.
const mockDataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

function setupCanvasMock() {
  const mockCtx = {
    scale: vi.fn(),
    fillStyle: '',
    fillRect: vi.fn(),
  }
  const origGetContext = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue(mockCtx) as never
  const origToDataURL = HTMLCanvasElement.prototype.toDataURL
  HTMLCanvasElement.prototype.toDataURL = vi.fn().mockReturnValue(mockDataUrl)
  return () => {
    HTMLCanvasElement.prototype.getContext = origGetContext
    HTMLCanvasElement.prototype.toDataURL = origToDataURL
  }
}

describe('captureScreenshot()', () => {
  let restoreCanvas: () => void

  beforeAll(() => {
    restoreCanvas = setupCanvasMock()
  })

  afterAll(() => {
    restoreCanvas()
  })

  it('US-SDK-01: retourne une data URL base64 PNG', async () => {
    const result = await captureScreenshot()
    expect(result).not.toBeNull()
    expect(result).toMatch(/^data:image\/png;base64,/)
  })

  it('US-SDK-01: masque les champs input[type="password"] pendant la capture et les restaure après', async () => {
    // Create a password input in jsdom
    const input = document.createElement('input')
    input.type = 'password'
    input.value = 'super-secret-password'
    document.body.appendChild(input)

    let valueDuringCapture: string | undefined

    // Override toDataURL to spy on input value at capture time
    const origToDataURL = HTMLCanvasElement.prototype.toDataURL
    HTMLCanvasElement.prototype.toDataURL = vi.fn().mockImplementation(function () {
      valueDuringCapture = input.value
      return mockDataUrl
    })

    await captureScreenshot()

    HTMLCanvasElement.prototype.toDataURL = origToDataURL

    // During capture, value should have been masked
    expect(valueDuringCapture).toBe('••••••••')

    // After capture, value should be restored
    expect(input.value).toBe('super-secret-password')

    document.body.removeChild(input)
  })
})

describe('BehavioralCapture', () => {
  let capture: BehavioralCapture

  beforeEach(() => {
    capture = new BehavioralCapture(true, true)
    capture.start()
  })

  afterEach(() => {
    capture.stop()
  })

  describe('US-SDK-02: détection du rage click', () => {
    it('détecte un rage click après 3 clics rapides sur le même élément', () => {
      const button = document.createElement('button')
      button.id = 'submit-btn'
      document.body.appendChild(button)

      // Fire 3 clicks in rapid succession (same tick = all within 1s)
      button.click()
      button.click()
      button.click()

      const signals = capture.getSignals()
      const rageClick = signals.find((s) => s.type === 'rage_click')
      expect(rageClick).toBeDefined()
      expect(rageClick?.target).toBe('#submit-btn')

      document.body.removeChild(button)
    })

    it('ne détecte pas de rage click avec seulement 2 clics', () => {
      const btn = document.createElement('button')
      btn.id = 'btn-two'
      document.body.appendChild(btn)

      btn.click()
      btn.click()

      const signals = capture.getSignals()
      const rageClick = signals.find((s) => s.type === 'rage_click')
      expect(rageClick).toBeUndefined()

      // All signals should be regular clicks
      expect(signals.every((s) => s.type === 'click')).toBe(true)

      document.body.removeChild(btn)
    })
  })

  describe('US-SDK-03: capture des logs console', () => {
    it('capture console.error', () => {
      console.error('test error message', { detail: 'some error' })

      const logs = capture.getConsoleLogs()
      const errorEntry = logs.find((l) => l.level === 'error')
      expect(errorEntry).toBeDefined()
      expect(errorEntry?.args[0]).toBe('test error message')
    })

    it('capture console.warn', () => {
      console.warn('test warning message')

      const logs = capture.getConsoleLogs()
      const warnEntry = logs.find((l) => l.level === 'warn')
      expect(warnEntry).toBeDefined()
      expect(warnEntry?.args[0]).toBe('test warning message')
    })

    it('n\'capture pas les logs si captureConsole est false', () => {
      capture.stop()
      const captureNone = new BehavioralCapture(false, false)
      captureNone.start()

      console.error('should not be captured')
      console.warn('should not be captured')

      const logs = captureNone.getConsoleLogs()
      expect(logs).toHaveLength(0)

      captureNone.stop()
    })

    it('inclut un timestamp dans chaque entrée', () => {
      const before = Date.now()
      console.error('timestamped error')
      const after = Date.now()

      const logs = capture.getConsoleLogs()
      const entry = logs.find((l) => l.level === 'error' && l.args[0] === 'timestamped error')
      expect(entry).toBeDefined()
      expect(entry!.timestamp).toBeGreaterThanOrEqual(before)
      expect(entry!.timestamp).toBeLessThanOrEqual(after)
    })
  })
})

describe('HesitationDetector', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('US-SDK-09: émet un signal hesitation après le délai d\'inactivité', () => {
    const detected: BehavioralSignal[] = []
    const capture = new BehavioralCapture(false, true, {
      hesitationMs: 5000,
      onSignalDetected: (s) => detected.push(s),
    })
    capture.start()

    vi.advanceTimersByTime(5001)

    expect(detected).toHaveLength(1)
    expect(detected[0]!.type).toBe('hesitation')

    capture.stop()
  })

  it('US-SDK-09: le timer est réinitialisé par un clic', () => {
    const detected: BehavioralSignal[] = []
    const capture = new BehavioralCapture(false, true, {
      hesitationMs: 5000,
      onSignalDetected: (s) => detected.push(s),
    })
    capture.start()

    const btn = document.createElement('button')
    document.body.appendChild(btn)

    // Click at 3s — resets the timer
    vi.advanceTimersByTime(3000)
    btn.click()

    // Advance 4s more (3+4 = 7s total, but timer reset at 3s, so only 4s elapsed since reset)
    vi.advanceTimersByTime(4000)

    // 4s < 5s threshold → no signal yet
    expect(detected).toHaveLength(0)

    // Advance 2s more — 6s since last click → fires
    vi.advanceTimersByTime(2000)
    expect(detected).toHaveLength(1)
    expect(detected[0]!.type).toBe('hesitation')

    document.body.removeChild(btn)
    capture.stop()
  })

  it('US-SDK-09: ne se déclenche qu\'une seule fois par session', () => {
    const detected: BehavioralSignal[] = []
    const capture = new BehavioralCapture(false, true, {
      hesitationMs: 1000,
      onSignalDetected: (s) => detected.push(s),
    })
    capture.start()

    vi.advanceTimersByTime(1500)
    vi.advanceTimersByTime(1500) // would fire again if not guarded

    expect(detected).toHaveLength(1)

    capture.stop()
  })
})

describe('FormAbandonDetector', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('US-SDK-06: émet form_abandon après inactivité sur formulaire dirty', () => {
    const detected: BehavioralSignal[] = []
    const capture = new BehavioralCapture(false, true, {
      formAbandonMs: 10000,
      onSignalDetected: (s) => detected.push(s),
    })
    capture.start()

    const input = document.createElement('input')
    document.body.appendChild(input)

    // Simulate user typing → dispatch on the element so it bubbles to document
    input.value = 'partial text'
    input.dispatchEvent(new Event('input', { bubbles: true }))

    // Wait past the inactivity threshold
    vi.advanceTimersByTime(10001)

    expect(detected).toHaveLength(1)
    expect(detected[0]!.type).toBe('form_abandon')

    document.body.removeChild(input)
    capture.stop()
  })

  it('US-SDK-06: ne se déclenche pas si le formulaire est vierge', () => {
    const detected: BehavioralSignal[] = []
    const capture = new BehavioralCapture(false, true, {
      formAbandonMs: 5000,
      onSignalDetected: (s) => detected.push(s),
    })
    capture.start()

    // No input event — form stays clean
    vi.advanceTimersByTime(10000)

    expect(detected).toHaveLength(0)

    capture.stop()
  })

  it('US-SDK-06: ne se déclenche pas si le formulaire est soumis', () => {
    const detected: BehavioralSignal[] = []
    const capture = new BehavioralCapture(false, true, {
      formAbandonMs: 5000,
      onSignalDetected: (s) => detected.push(s),
    })
    capture.start()

    const input = document.createElement('input')
    document.body.appendChild(input)

    // User types (dispatch on element so tagName check passes)
    input.dispatchEvent(new Event('input', { bubbles: true }))

    vi.advanceTimersByTime(2000)

    // Form submitted before timer fires
    document.dispatchEvent(new Event('submit', { bubbles: true }))

    vi.advanceTimersByTime(5000)

    expect(detected).toHaveLength(0)

    document.body.removeChild(input)
    capture.stop()
  })

  it('US-SDK-06: ne se déclenche qu\'une seule fois par session', () => {
    const detected: BehavioralSignal[] = []
    const capture = new BehavioralCapture(false, true, {
      formAbandonMs: 1000,
      onSignalDetected: (s) => detected.push(s),
    })
    capture.start()

    const input = document.createElement('input')
    document.body.appendChild(input)

    input.dispatchEvent(new Event('input', { bubbles: true }))
    vi.advanceTimersByTime(1500)

    // Another input after the signal — should not fire a second time
    input.dispatchEvent(new Event('input', { bubbles: true }))
    vi.advanceTimersByTime(2000)

    expect(detected).toHaveLength(1)

    document.body.removeChild(input)
    capture.stop()
  })
})

describe('Rage click → onSignalDetected callback', () => {
  it('US-SDK-05: appelle onSignalDetected avec rage_click', () => {
    const detected: BehavioralSignal[] = []
    const capture = new BehavioralCapture(false, true, {
      onSignalDetected: (s) => detected.push(s),
    })
    capture.start()

    const btn = document.createElement('button')
    btn.id = 'rage-btn'
    document.body.appendChild(btn)

    btn.click()
    btn.click()
    btn.click()

    expect(detected).toHaveLength(1)
    expect(detected[0]!.type).toBe('rage_click')
    expect(detected[0]!.target).toBe('#rage-btn')

    document.body.removeChild(btn)
    capture.stop()
  })
})
