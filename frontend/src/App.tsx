import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ChevronDown, CircleAlert, LoaderCircle, Plus, Snowflake, Sparkles, TreePine } from 'lucide-react'
import { canChangeApi, createStory, initialApi, listStories, loadAudiences, readStory, saveApi, saveAudiences } from './api'
import { ConnectionDialog, CreateDialog, StoryDialog, orbTransitionMs } from './Dialogs'
import { MusicToggle } from './MusicToggle'
import { audienceNames } from './stories'
import type { Audience, AudienceFilter, Story, StoryInput, Summary } from './stories'
import { focusSphere, ornamentsPerPage, WinterScene } from './WinterScene'
import type { OrbFocus } from './WinterScene'

type Status = 'checking' | 'live' | 'unavailable'
type Overlay = 'connection' | 'create' | 'reader'

const filters: AudienceFilter[] = ['todas', 'infantil', 'grandes']
const statusLabels: Record<Status, string> = {
  checking: 'Conectando…', live: 'Conectado a API', unavailable: 'Sin conexión',
}

function setStoryLink(id: string | null) {
  const url = new URL(window.location.href)
  if (id) url.searchParams.set('story', id)
  else url.searchParams.delete('story')
  window.history.replaceState(window.history.state, '', url)
}

export function App() {
  const [base, setBase] = useState(initialApi)
  const [retry, setRetry] = useState(0)
  const [status, setStatus] = useState<Status>('checking')
  const [apiStories, setApiStories] = useState<Summary[]>([])
  const [audiences, setAudiences] = useState(() => loadAudiences(base))
  const [filter, setFilter] = useState<AudienceFilter>('todas')
  const [page, setPage] = useState(0)
  const [focus, setFocus] = useState<OrbFocus | null>(null)
  const [closing, setClosing] = useState(false)
  const [overlay, setOverlay] = useState<Overlay | null>(null)
  const [reader, setReader] = useState<{ story: Story; audience: Audience } | null>(null)
  const [notice, setNotice] = useState('')
  const readerRequest = useRef<AbortController | null>(null)
  const writerRequest = useRef<AbortController | null>(null)
  const closeTimer = useRef<number | undefined>(undefined)
  const opener = useRef<HTMLElement | null>(null)
  const requestedStory = useRef(new URLSearchParams(window.location.search).get('story'))

  useEffect(() => {
    const controller = new AbortController()
    listStories(base, controller.signal).then((items) => {
      if (controller.signal.aborted) return
      setApiStories(items)
      setStatus('live')
    }).catch(() => {
      if (!controller.signal.aborted) setStatus('unavailable')
    })
    return () => controller.abort()
  }, [base, retry])

  useEffect(() => () => {
    readerRequest.current?.abort()
    writerRequest.current?.abort()
    window.clearTimeout(closeTimer.current)
  }, [])

  const all = status === 'live' ? apiStories : []
  function audienceOf(id: string): Audience {
    return audiences[id] ?? 'infantil'
  }
  const filtered = filter === 'todas' ? all : all.filter((story) => audienceOf(story.id) === filter)
  const pageCount = Math.max(1, Math.ceil(filtered.length / ornamentsPerPage))
  const currentPage = Math.min(page, pageCount - 1)
  const visible = filtered.slice(currentPage * ornamentsPerPage, (currentPage + 1) * ornamentsPerPage)

  function connect(address: string) {
    saveApi(address)
    setBase(address)
    setAudiences(loadAudiences(address))
    retryConnection()
    setPage(0)
    setOverlay(null)
  }

  function retryConnection() {
    setStatus('checking')
    setNotice('')
    setRetry((value) => value + 1)
  }

  async function openStory(summary: Summary, point: OrbFocus) {
    readerRequest.current?.abort()
    const controller = new AbortController()
    readerRequest.current = controller
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setNotice('')
    setFocus(point)
    setOverlay('reader')
    try {
      const story = await readStory(base, summary.id, controller.signal)
      if (controller.signal.aborted) return
      setStoryLink(story.id)
      setReader({ story, audience: audienceOf(story.id) })
    } catch {
      if (!controller.signal.aborted) {
        closeReader()
        setNotice('No pudimos abrir este cuento. Verificá la conexión o probá otra esfera.')
        setRetry((value) => value + 1)
      }
    } finally {
      if (readerRequest.current === controller) readerRequest.current = null
    }
  }

  useEffect(() => {
    const id = requestedStory.current
    if (!id || status !== 'live') return
    requestedStory.current = null
    const story = all.find((item) => item.id === id)
    if (story) {
      setPage(Math.floor(all.indexOf(story) / ornamentsPerPage))
      void openStory(story, focusSphere(document.getElementById('ornament-' + story.id), story.ornament_color))
    } else {
      setNotice('Este enlace no corresponde a un cuento del pino actual.')
    }
  })

  function closeReader() {
    if (closeTimer.current !== undefined) return
    readerRequest.current?.abort()
    setClosing(true)
    setStoryLink(null)
    const delay = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : orbTransitionMs
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = undefined
      setOverlay(null)
      setReader(null)
      setClosing(false)
      window.requestAnimationFrame(() => {
        if (opener.current?.isConnected) opener.current.focus({ preventScroll: true })
      })
    }, delay)
  }

  function showOverlay(value: Overlay) {
    readerRequest.current?.abort()
    setOverlay(value)
  }

  function selectFilter(value: AudienceFilter) {
    if (value === filter) return
    const apply = () => { setFilter(value); setPage(0) }
    if (document.startViewTransition && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.startViewTransition(() => flushSync(apply))
    } else {
      apply()
    }
  }

  async function addStory(input: StoryInput) {
    if (status !== 'live') throw new Error('La API no está disponible.')
    const controller = new AbortController()
    writerRequest.current = controller
    try {
      const story = await createStory(base, input, controller.signal)
      if (controller.signal.aborted) return
      const updated = { ...audiences, [story.id]: input.audience }
      setAudiences(updated)
      saveAudiences(base, updated)
      setApiStories((current) => [...current, story].sort((first, second) => first.tree_slot - second.tree_slot))
      setFilter('todas')
      setPage(Math.floor(all.filter((item) => item.tree_slot < story.tree_slot).length / ornamentsPerPage))
      setStoryLink(story.id)
      opener.current = document.getElementById('create-ornament')
      setFocus(focusSphere(null, story.ornament_color))
      setReader({ story, audience: input.audience })
      setOverlay('reader')
    } catch (error) {
      if (!controller.signal.aborted) setRetry((value) => value + 1)
      throw error
    } finally {
      if (writerRequest.current === controller) writerRequest.current = null
    }
  }

  const connectionStatus = <><span className={'connection-dot ' + status} aria-hidden="true" />{statusLabels[status]}</>

  return (
    <div className="app-shell">
      <header className="main-header w-full">
        <div className="header-inner">
          <a className="brand" href={window.location.pathname} aria-label="LuxPine, volver al inicio">
            <span className="brand-icon"><TreePine size={21} strokeWidth={1.65} /><Sparkles size={11} aria-hidden="true" /></span>
            <strong>LuxPine</strong>
          </a>
          <div className="header-actions">
            {canChangeApi ? (
              <button type="button" className="connection-button" onClick={() => showOverlay('connection')} title="Cambiar la URL de la API">
                {connectionStatus}<ChevronDown size={13} aria-hidden="true" />
              </button>
            ) : <span className="connection-button connection-status">{connectionStatus}</span>}
            <button type="button" id="create-ornament" className="button-gold create-button" disabled={status !== 'live'} onClick={() => showOverlay('create')}>
              <Plus size={19} strokeWidth={2} aria-hidden="true" /><span>Crear nueva esfera</span>
            </button>
          </div>
        </div>
        <div className="filter-hud">
          <div className="filters" role="group" aria-label="Filtrar cuentos por público">
            {filters.map((option) => (
              <button type="button" key={option} aria-pressed={filter === option}
                onClick={() => selectFilter(option)}>
                {option === 'todas' ? 'Todas' : audienceNames[option]}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main aria-label="El pino de los cuentos">
        <WinterScene stories={visible} focus={focus} zoomed={overlay === 'reader' && !closing} onSelect={(story, point) => void openStory(story, point)}
          page={currentPage} pageCount={pageCount} onPage={setPage}>
          {status === 'checking' && (
            <p className="empty-scene" role="status"><LoaderCircle className="spin" size={17} aria-hidden="true" /> Cargando cuentos…</p>
          )}
          {status === 'unavailable' && (
            <div className="empty-scene">
              <p role="alert">No pudimos cargar los cuentos.</p>
              <button type="button" className="button-muted" onClick={retryConnection}>Reintentar</button>
            </div>
          )}
          {status === 'live' && !visible.length && (
            <p className="empty-scene" role="status">{all.length ? 'Todavía no hay cuentos para este público.' : 'Todavía no hay cuentos en el pino.'}</p>
          )}
        </WinterScene>
        {status === 'live' && visible.length > 0 && (
          <div className="experience-meta">
            <p role="status"><Snowflake size={15} aria-hidden="true" /> {filtered.length} {filtered.length === 1 ? 'esfera en el pino' : 'esferas en el pino'}</p>
          </div>
        )}
        {notice && <p className="notice" role="alert"><CircleAlert size={17} />{notice}</p>}
      </main>

      <MusicToggle />
      {overlay === 'connection' && <ConnectionDialog base={base} onSave={connect} onClose={() => setOverlay(null)} />}
      {overlay === 'create' && <CreateDialog onCreate={addStory} onClose={() => setOverlay(null)} />}
      {overlay === 'reader' && focus && <StoryDialog reader={reader} focus={focus} closing={closing} onClose={closeReader} />}
    </div>
  )
}
