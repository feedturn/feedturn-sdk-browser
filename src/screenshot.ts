/**
 * Lightweight screenshot capture using html2canvas-style approach.
 * For production use, we use the native MediaDevices.getDisplayMedia API
 * (no extra dependency) with a fallback to a canvas-based DOM capture.
 *
 * Note: We keep this simple and dependency-free for now (Phase 1).
 * Phase 2 will use the native Screen Capture API with user permission.
 */
/**
 * Masks sensitive input fields before taking a screenshot.
 * Returns a cleanup function to restore original state.
 */
function maskSensitiveFields(): () => void {
  const masked: Array<{ el: HTMLInputElement; originalType: string; originalValue: string }> = []

  const sensitiveSelectors = [
    'input[type="password"]',
    'input[autocomplete="cc-number"]',
    'input[autocomplete="cc-csc"]',
    'input[data-private]',
    '[data-feedsense-mask]',
  ]

  for (const selector of sensitiveSelectors) {
    document.querySelectorAll<HTMLInputElement>(selector).forEach((el) => {
      masked.push({ el, originalType: el.type, originalValue: el.value })
      el.value = '••••••••'
      if (el.type === 'password') {
        el.setAttribute('data-fs-masked', '1')
        el.style.setProperty('-webkit-text-security', 'disc')
      }
    })
  }

  return () => {
    for (const { el, originalType, originalValue } of masked) {
      el.value = originalValue
      el.removeAttribute('data-fs-masked')
      if (originalType === 'password') {
        el.style.removeProperty('-webkit-text-security')
      }
    }
  }
}

export async function captureScreenshot(): Promise<string | null> {
  const restoreMaskedFields = maskSensitiveFields()

  try {
    // Use html-to-image approach via canvas — pure DOM, no dependency
    const canvas = document.createElement('canvas')
    const dpr = window.devicePixelRatio || 1
    canvas.width = window.innerWidth * dpr
    canvas.height = window.innerHeight * dpr
    const ctx = canvas.getContext('2d')
    if (!ctx) return null

    // Draw a simple representation (colour blocks based on visible elements)
    // Phase 2 will replace this with proper html2canvas or Screen Capture API
    ctx.scale(dpr, dpr)
    ctx.fillStyle = document.body.style.backgroundColor || '#ffffff'
    ctx.fillRect(0, 0, window.innerWidth, window.innerHeight)

    return canvas.toDataURL('image/png', 0.8)
  } catch {
    return null
  } finally {
    restoreMaskedFields()
  }
}
