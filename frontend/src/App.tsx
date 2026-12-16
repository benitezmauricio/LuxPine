import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ChevronDown, CircleAlert, LoaderCircle, Plus, Snowflake, Sparkles, TreePine } from 'lucide-react'
import { createStory, initialApi, listStories, loadAudiences, readStory, saveApi, saveAudiences } from './api'
import { addDemoStory, demoStories } from './demo'
import { ConnectionDialog, CreateDialog, StoryDialog, orbTransitionMs } from './Dialogs'
import { MusicToggle } from './MusicToggle'
import { audienceNames } from './stories'
import type { Audience, AudienceFilter, Story, StoryInput, Summary } from './stories'
import { focusSphere, ornamentsPerPage, WinterScene } from './WinterScene'
import type { OrbFocus } from './WinterScene'

type Status = 'checking' | 'live' | 'demo'
type Overlay = 'connection' | 'create' | 'reader'

const filters: AudienceFilter[] = ['todas', 'infantil', 'grandes']
const statusLabels: Record<Status, string> = {
  checking: 'Conectando…', live: 'Conectado a API', demo: 'Modo Demo',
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
  const [demo, setDemo] = useState(demoStories)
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
      if (!controller.signal.aborted) setStatus('demo')
    })
    return () => controller.abort()
  }, [base, retry])

  useEffect(() => () => {
    readerRequest.current?.abort()
    writerRequest.current?.abort()
    window.clearTimeout(closeTimer.current)
  }, [])

  const all: Summary[] = status === 'live' ? apiStories : status === 'demo' ? demo : []
  function audienceOf(id: string): Audience {
    return (status === 'demo' ? demo.find((story) => story.id === id)?.audience : audiences[id]) ?? 'infantil'
  }
  const filtered = filter === 'todas' ? all : all.filter((story) => audienceOf(story.id) === filter)
  const pageCount = Math.max(1, Math.ceil(filtered.length / ornamentsPerPage))
  const currentPage = Math.min(page, pageCount - 1)
  const visible = filtered.slice(currentPage * ornamentsPerPage, (currentPage + 1) * ornamentsPerPage)

  function connect(address: string) {
    saveApi(address)
    setBase(address)
    setAudiences(loadAudiences(address))
    setStatus('checking')
    setRetry((value) => value + 1)
    setPage(0)
    setNotice('')
    setOverlay(null)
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
      const story = status === 'demo' ? demo.find((item) => item.id === summary.id) : await readStory(base, summary.id, controller.signal)
      if (!story) throw new Error('No encontramos el cuento.')
      if (controller.signal.aborted) return
      setStoryLink(story.id)
      setReader({ story, audience: audienceOf(story.id) })
    } catch {
      if (!controller.signal.aborted) {
        closeReader()
        setNotice('No pudimos abrir este cuento. Verificá la conexión o probá otra esfera.')
        if (status === 'live') setRetry((value) => value + 1)
      }
    } finally {
      if (readerRequest.current === controller) readerRequest.current = null
    }
  }

  useEffect(() => {
    const id = requestedStory.current
    if (!id || status === 'checking') return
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
    const controller = new AbortController()
    writerRequest.current = controller
    try {
      let story: Story
      if (status === 'live') {
        story = await createStory(base, input, controller.signal)
        const updated = { ...audiences, [story.id]: input.audience }
        setAudiences(updated)
        saveAudiences(base, updated)
        setApiStories((current) => [...current, story].sort((first, second) => first.tree_slot - second.tree_slot))
      } else {
        const sample = addDemoStory(input, demo)
        story = sample
        setDemo((current) => [...current, sample])
      }
      if (controller.signal.aborted) return
      setFilter('todas')
      setPage(Math.floor(all.filter((item) => item.tree_slot < story.tree_slot).length / ornamentsPerPage))
      setStoryLink(story.id)
      opener.current = document.getElementById('create-ornament')
      setFocus(focusSphere(null, story.ornament_color))
      setReader({ story, audience: input.audience })
      setOverlay('reader')
    } catch (error) {
      if (status === 'live' && !controller.signal.aborted) setRetry((value) => value + 1)
      throw error
    } finally {
      if (writerRequest.current === controller) writerRequest.current = null
    }
  }

  return (
    <div className="app-shell">
      <header className="main-header w-full">
        <div className="header-inner">
          <a className="brand" href={window.location.pathname} aria-label="LuxPine, volver al inicio">
            <span className="brand-icon"><TreePine size={21} strokeWidth={1.65} /><Sparkles size={11} aria-hidden="true" /></span>
            <strong>LuxPine</strong>
          </a>
          <div className="header-actions">
            <button type="button" className="connection-button" onClick={() => showOverlay('connection')} title="Cambiar la URL de la API">
              <span className={'connection-dot ' + status} aria-hidden="true" />
              {statusLabels[status]}
              <ChevronDown size={13} aria-hidden="true" />
            </button>
            <button type="button" id="create-ornament" className="button-gold create-button" disabled={status === 'checking'} onClick={() => showOverlay('create')}>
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
          page={currentPage} pageCount={pageCount} onPage={setPage} loading={status === 'checking'} />
        <div className="experience-meta">
          <p role="status">
            {status === 'checking' ? <LoaderCircle size={14} className="spin" /> : <Snowflake size={15} />}
            {status === 'checking' ? 'Buscando cuentos' : filtered.length + (filtered.length === 1 ? ' esfera en el pino' : ' esferas en el pino')}
          </p>
        </div>
        {notice && <p className="notice" role="alert"><CircleAlert size={17} />{notice}</p>}
      </main>

      <MusicToggle />
      {overlay === 'connection' && <ConnectionDialog base={base} onSave={connect} onClose={() => setOverlay(null)} />}
      {overlay === 'create' && <CreateDialog local={status === 'demo'} onCreate={addStory} onClose={() => setOverlay(null)} />}
      {overlay === 'reader' && focus && <StoryDialog reader={reader} focus={focus} closing={closing} onClose={closeReader} />}
    </div>
  )
}
