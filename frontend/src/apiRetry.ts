const wakeupPolicy = {
  totalMs: 85_000,
  attemptMs: 14_000,
  initialDelayMs: 4_000,
  maxDelayMs: 5_000,
}

export const revalidationPolicy = { ...wakeupPolicy, totalMs: 30_000, initialDelayMs: 1_000, maxAttempts: 2 }

export class ApiHttpError extends Error {
  constructor(readonly status: number) {
    super('La API respondió con un error (' + status + ').')
  }
}

function retryable(error: unknown): boolean {
  if (error instanceof ApiHttpError) {
    return (error.status >= 500 && error.status < 600) || error.status === 408 || error.status === 429
  }
  // A warming server can return HTML, or fail before the browser receives a readable response.
  return error instanceof TypeError || error instanceof SyntaxError
    || (error instanceof DOMException && ['TimeoutError', 'AbortError', 'NetworkError'].includes(error.name))
}

function waitForRetry(delay: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted()
    function abort() {
      clearTimeout(timer)
      reject(signal.reason)
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort)
      resolve()
    }, delay)
    signal.addEventListener('abort', abort, { once: true })
  })
}

export async function retryWhileWaking<T>(
  attempt: (timeoutMs: number) => Promise<T>,
  signal: AbortSignal,
  policy: typeof wakeupPolicy & { maxAttempts?: number } = wakeupPolicy,
): Promise<T> {
  const deadline = Date.now() + policy.totalMs
  let delay = policy.initialDelayMs
  for (let attemptNumber = 1; ; attemptNumber++) {
    signal.throwIfAborted()
    const remaining = deadline - Date.now()
    if (remaining <= 0) throw new DOMException('API wake-up timed out.', 'TimeoutError')
    try {
      return await attempt(Math.min(policy.attemptMs, remaining))
    } catch (error) {
      signal.throwIfAborted()
      if (!retryable(error) || attemptNumber === policy.maxAttempts || Date.now() + delay >= deadline) throw error
      await waitForRetry(delay, signal)
      delay = Math.min(policy.maxDelayMs, delay + 250)
    }
  }
}
