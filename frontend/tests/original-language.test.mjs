import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

test('uses the same original-language label in both interfaces', async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL('../', import.meta.url)),
    configFile: false,
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, watch: null, ws: false },
  })
  try {
    const { originalLanguageLabel } = await vite.ssrLoadModule('/src/i18n.ts')
    assert.equal(originalLanguageLabel('en', 'en', false), 'Original: EN')
    assert.equal(originalLanguageLabel('es', 'es', false), 'Original: ES')
    assert.equal(originalLanguageLabel('en', 'es', false), 'Original: EN')
    assert.equal(originalLanguageLabel('es', 'en', false), 'Original: ES')
    assert.equal(originalLanguageLabel('en', 'es', true), 'Original: EN · Traducido')
    assert.equal(originalLanguageLabel('es', 'en', true), 'Original: ES · Translated')
    assert.equal(originalLanguageLabel('en', 'en', true), 'Original: EN')
  } finally {
    await vite.close()
  }
})
