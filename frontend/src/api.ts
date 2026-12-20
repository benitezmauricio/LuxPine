import type { Draft, Story, StoryInput, Summary, Translation } from './stories'
import type { Language } from './i18n'
import { ApiHttpError, revalidationPolicy, retryWhileWaking } from './apiRetry'

const API_KEY = 'luxpine:api-url'
const LOCAL_API = 'http://localhost:8000'
const configuredApi = import.meta.env.VITE_API_URL?.trim()
export const canChangeApi = !configuredApi

export function stored<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key)
    return value === null ? fallback : JSON.parse(value) as T
  } catch {
    return fallback
  }
}

export function persist<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Browsers can disable storage. The current session can still use the app.
  }
}

export function apiAddress(address: string): string {
  const url = new URL(address.trim())
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('Ingresá una URL HTTP o HTTPS sin credenciales ni parámetros.')
  }
  return url.href.replace(/\/+$/, '')
}

export function initialApi(): string {
  if (configuredApi) return configuredApi.replace(/\/+$/, '')
  try {
    return apiAddress(stored(API_KEY, LOCAL_API))
  } catch {
    return LOCAL_API
  }
}

export function saveApi(address: string) {
  persist(API_KEY, address)
}

async function request<T>(base: string, path: string, signal: AbortSignal, body?: object, timeout = 4500): Promise<T> {
  signal.throwIfAborted()
  const controller = new AbortController()
  const cancel = () => controller.abort(signal.reason)
  const timer = window.setTimeout(() => controller.abort(new DOMException('API request timed out.', 'TimeoutError')), timeout)
  signal.addEventListener('abort', cancel, { once: true })
  try {
    const response = await fetch(apiAddress(base) + '/api/v1/stories' + path, {
      signal: controller.signal,
      ...(body
        ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
        : { cache: 'no-store' }),
    })
    if (!response.ok) throw new ApiHttpError(response.status)
    return await response.json() as T
  } finally {
    window.clearTimeout(timer)
    signal.removeEventListener('abort', cancel)
  }
}

export async function listStories(base: string, signal: AbortSignal, revalidate = false): Promise<Summary[]> {
  const address = apiAddress(base)
  const result = await retryWhileWaking(
    timeout => request<Summary[]>(address, '', signal, undefined, timeout),
    signal,
    revalidate ? revalidationPolicy : undefined,
  )
  if (!Array.isArray(result)) throw new Error('La API no devolvió una lista de cuentos.')
  return result
}

export function readStory(base: string, id: string, signal: AbortSignal): Promise<Story> {
  return request(base, '/' + encodeURIComponent(id), signal)
}

export function translateStory(base: string, id: string, language: Language, signal: AbortSignal): Promise<Translation> {
  return request(base, '/' + encodeURIComponent(id) + '/translations', signal, { language }, 55_000)
}

export async function createStory(base: string, input: StoryInput, language: Language, signal: AbortSignal,
  onSave: (illustrations: boolean) => void): Promise<Story> {
  const audience = input.audience === 'grandes' ? 'adults' : 'kids'
  const draft = await request<Draft & { illustrations_enabled?: boolean }>(base, '/suggest', signal, {
    idea: input.idea, mode: 'complete', language, title_hint: input.title || undefined,
    theme_hint: input.theme, tone: input.tone, audience,
  }, 50000)
  onSave(Boolean(draft.illustrations_enabled && draft.scenes.some(scene => scene.image_prompt)))
  return request(base, '', signal, {
    title: input.title || draft.title,
    ornament_color: draft.ornament_color,
    theme: input.theme,
    palette: draft.palette,
    character: draft.character,
    scenes: draft.scenes,
    prompt_seed: input.idea,
    source: 'WEB',
    language,
    audience,
  }, 22000)
}
