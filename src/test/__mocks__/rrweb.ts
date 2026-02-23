// Stub for rrweb used during tests.
// rrweb is an optional peer dependency (session replay); it is not installed
// in the test environment. DomRecorder.start() catches import failures at
// runtime, but Vite's import-analysis plugin fails at transform time.
// This alias resolves 'rrweb' to a no-op stub so Vite can build the module.

export function record(_opts: Record<string, unknown>): () => void {
  return () => {}
}
