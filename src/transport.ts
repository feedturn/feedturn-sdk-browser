import type { FeedbackPayload } from './types'

const RETRY_DELAYS = [1000, 3000, 8000]

export async function submitFeedback(apiUrl: string, payload: FeedbackPayload): Promise<{ trackingToken: string }> {
  let lastError: unknown

  for (let attempt = 0; attempt <= RETRY_DELAYS.length; attempt++) {
    try {
      const response = await fetch(`${apiUrl}/v1/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true,
      })

      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { error?: { message?: string } }
        throw new Error(body.error?.message ?? `HTTP ${response.status}`)
      }

      const data = (await response.json()) as { data: { trackingToken: string } }
      return data.data
    } catch (e) {
      lastError = e
      const delay = RETRY_DELAYS[attempt]
      if (delay !== undefined) {
        await new Promise((r) => setTimeout(r, delay))
      }
    }
  }

  throw lastError
}

export async function uploadScreenshot(
  apiUrl: string,
  feedbackId: string,
  apiKey: string,
  dataUrl: string
): Promise<void> {
  // Convert data URL to Blob
  const [header, base64] = dataUrl.split(',')
  const mimeMatch = header?.match(/:(.*?);/)
  const mime = mimeMatch?.[1] ?? 'image/png'
  const binary = atob(base64 ?? '')
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  const blob = new Blob([bytes], { type: mime })

  // Get presigned upload URL
  const presignRes = await fetch(`${apiUrl}/v1/feedback/${feedbackId}/media`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
    },
    body: JSON.stringify({ contentType: mime, size: blob.size }),
  })

  if (!presignRes.ok) return

  const { data } = (await presignRes.json()) as { data: { uploadUrl: string } }

  // Upload to object storage
  await fetch(data.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': mime },
    body: blob,
  })
}
