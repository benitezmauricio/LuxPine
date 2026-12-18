import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

test('API wake-up retries', async (t) => {
  const vite = await createServer({
    root: fileURLToPath(new URL('../', import.meta.url)),
    configFile: false,
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, watch: null, ws: false },
  })
  try {
    const { ApiHttpError, retryWhileWaking } = await vite.ssrLoadModule('/src/apiRetry.ts')
    const policy = { totalMs: 1000, attemptMs: 150, initialDelayMs: 1, maxDelayMs: 2 }

    await t.test('recovers from a 502 and an initial request timeout', async () => {
      const stories = [{ id: 'from-api' }]
      let attempts = 0
      const result = await retryWhileWaking(async (timeout) => {
        assert.equal(timeout, 150)
        attempts += 1
        if (attempts === 1) throw new ApiHttpError(502)
        if (attempts === 2) throw new DOMException('Request timed out', 'TimeoutError')
        return stories
      }, new AbortController().signal, policy)
      assert.equal(attempts, 3)
      assert.deepEqual(result, stories)
    })

    await t.test('retries a warming page and a network failure', async () => {
      let attempts = 0
      await retryWhileWaking(async () => {
        attempts += 1
        if (attempts === 1) return new Response('<html>Waking up</html>').json()
        if (attempts === 2) throw new TypeError('Failed to fetch')
        return []
      }, new AbortController().signal, policy)
      assert.equal(attempts, 3)
    })

    await t.test('returns a definitive 404 without another attempt', async () => {
      let attempts = 0
      await assert.rejects(retryWhileWaking(async () => {
        attempts += 1
        throw new ApiHttpError(404)
      }, new AbortController().signal, policy), { status: 404 })
      assert.equal(attempts, 1)
    })

    await t.test('caps the last request at the remaining time and stops at the deadline', async (deadlineTest) => {
      let now = 0
      const timeouts = []
      deadlineTest.mock.method(Date, 'now', () => now)
      await assert.rejects(retryWhileWaking(async timeout => {
        timeouts.push(timeout)
        now += timeout
        throw new DOMException('Request timed out', 'TimeoutError')
      }, new AbortController().signal, {
        totalMs: 45, attemptMs: 25, initialDelayMs: 1, maxDelayMs: 1,
      }), { name: 'TimeoutError' })
      assert.deepEqual(timeouts, [25, 20])
    })

    await t.test('aborting during backoff prevents the next attempt', async () => {
      const controller = new AbortController()
      let attempts = 0
      await assert.rejects(retryWhileWaking(async () => {
        attempts += 1
        setTimeout(() => controller.abort(), 0)
        throw new ApiHttpError(503)
      }, controller.signal, { ...policy, initialDelayMs: 25, maxDelayMs: 25 }), { name: 'AbortError' })
      assert.equal(attempts, 1)
    })
  } finally {
    await vite.close()
  }
})
