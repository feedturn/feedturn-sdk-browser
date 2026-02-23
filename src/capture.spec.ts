import { describe, it, expect, vi, beforeEach, afterEach, beforeAll, afterAll } from 'vitest'
import { BehavioralCapture } from './capture'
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
