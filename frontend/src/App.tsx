import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronDown, CircleAlert, LoaderCircle, Plus, Snowflake, X } from 'lucide-react'
import { canChangeApi, createStory, initialApi, listStories, persist, readStory, saveApi, stored } from './api'
import { ConnectionDialog, CreateDialog, StoryDialog, readerCloseDelay } from './Dialogs'
import { StoryDirectory } from './StoryDirectory'
import { asiOneUrl } from './asiOne'
import { prepareSceneImage } from './sceneArtwork'
import { LanguageSwitch } from './LanguageSwitch'
import { MusicToggle } from './MusicToggle'
import { copy, initialLanguage, LanguageContext, saveLanguage } from './i18n'
import type { Language } from './i18n'
import type { Audience, AudienceFilter, Story, StoryInput, Summary, Translation } from './stories'
import { audienceOf } from './stories'
import { focusSphere, ornamentColor, ornamentsPerPage, WinterScene } from './WinterScene'
import type { OrbFocus } from './WinterScene'

type Status = 'checking' | 'live' | 'unavailable'
type Overlay = 'connection' | 'create' | 'directory' | 'reader'

const filters: AudienceFilter[] = ['todas', 'infantil', 'grandes']
const introStorageKey = 'luxpine_intro_dismissed_v1'
const emptyCatalog: Summary[] = []

function setStoryLink(id: string | null) {
  const url = new URL(window.location.href)
  if (id) url.searchParams.set('story', id)
  else url.searchParams.delete('story')
  window.history.replaceState(window.history.state, '', url)
}

export function App() {
  const [language, setLanguage] = useState(initialLanguage)
  const [introVisible, setIntroVisible] = useState(() => !stored(introStorageKey, false))
  const introHelp = useRef<HTMLButtonElement>(null)
  const directoryTrigger = useRef<HTMLButtonElement | null>(null)
  const t = copy[language]
  const [base, setBase] = useState(initialApi)
  const [retry, setRetry] = useState({ background: false })
  const [status, setStatus] = useState<Status>('checking')
  const [elapsed, setElapsed] = useState(0)
  const [apiStories, setApiStories] = useState<Summary[]>([])
  const [filter, setFilter] = useState<AudienceFilter>('todas')
  const [page, setPage] = useState(0)
  const [focus, setFocus] = useState<OrbFocus | null>(null)
  const [closing, setClosing] = useState(false)
  const [overlay, setOverlay] = useState<Overlay | null>(null)
  const [reader, setReader] = useState<{ story: Story; audience: Audience } | null>(null)
  const [notice, setNotice] = useState<'readError' | 'invalidLink' | ''>('')
  const readerRequest = useRef<AbortController | null>(null)
  const catalogRequest = useRef<AbortController | null>(null)
  const lastResume = useRef(0)
  const writerRequest = useRef<AbortController | null>(null)
  const closeTimer = useRef<number | undefined>(undefined)
  const opener = useRef<HTMLElement | null>(null)
  const requestedStory = useRef(new URLSearchParams(window.location.search).get('story'))
  const storyRequests = useRef(new Map<string, Promise<Story>>())

  const retryConnection = useCallback((background = false) => {
    catalogRequest.current?.abort()
    if (!background) {
      setElapsed(0)
      setStatus('checking')
      setNotice('')
    }
    setRetry({ background })
  }, [])

  function changeLanguage(value: Language) {
    setLanguage(value)
    saveLanguage(value)
  }

  function setIntro(open: boolean) {
    setIntroVisible(open)
    persist(introStorageKey, !open)
  }

  const rememberTranslation = useCallback((id: string, target: Language, translation: Translation) => {
    const withTranslation = (story: Story): Story => ({
      ...story, translations: { ...story.translations, [target]: translation },
    })
    const key = base + '/' + id
    const cached = storyRequests.current.get(key)
    if (cached) storyRequests.current.set(key, cached.then(withTranslation))
    setReader(current => current?.story.id === id ? { ...current, story: withTranslation(current.story) } : current)
    setApiStories(current => current.map(story => story.id === id
      ? { ...story, translated_titles: { ...story.translated_titles, [target]: translation.title } } : story))
  }, [base])

  useEffect(() => {
    document.documentElement.lang = language
    document.title = 'LuxPine · ' + t.main
    document.querySelector('meta[name="description"]')?.setAttribute('content', t.description)
  }, [language, t])

  useEffect(() => {
    if (status !== 'checking') return
    const start = Date.now()
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000)
    return () => window.clearInterval(timer)
  }, [status, retry])

  useEffect(() => {
    const controller = new AbortController()
    catalogRequest.current = controller
    queueMicrotask(() => {
      if (controller.signal.aborted) return
      void listStories(base, controller.signal, retry.background).then(items => {
        if (controller.signal.aborted) return
        setApiStories(items)
        setStatus('live')
      }).catch(() => {
        if (!controller.signal.aborted) setStatus('unavailable')
      }).finally(() => {
        if (catalogRequest.current === controller) catalogRequest.current = null
      })
    })
    return () => controller.abort()
  }, [base, retry])

  useEffect(() => {
    function reconnect() {
      const now = Date.now()
      if (now - lastResume.current < 750) return
      lastResume.current = now
      retryConnection(status === 'live')
    }
    function onVisibilityChange() {
      if (document.visibilityState === 'visible' && navigator.onLine) reconnect()
    }
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) reconnect()
    }
    window.addEventListener('online', reconnect)
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('pageshow', onPageShow)
    return () => {
      window.removeEventListener('online', reconnect)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [retryConnection, status])

  useEffect(() => () => {
    readerRequest.current?.abort()
    writerRequest.current?.abort()
    window.clearTimeout(closeTimer.current)
  }, [])

  const all = status === 'live' ? apiStories : emptyCatalog
  const filtered = filter === 'todas' ? all : all.filter((story) => audienceOf(story) === filter)
  const pageCount = Math.max(1, Math.ceil(filtered.length / ornamentsPerPage))
  const currentPage = Math.min(page, pageCount - 1)
  const visible = filtered.slice(currentPage * ornamentsPerPage, (currentPage + 1) * ornamentsPerPage)

  function connect(address: string) {
    saveApi(address)
    setBase(address)
    retryConnection()
    setPage(0)
    setOverlay(null)
  }

  function prepareStory(id: string) {
    const key = base + '/' + id
    const requests = storyRequests.current
    const cached = requests.get(key)
    if (cached) return cached
    const request = readStory(base, id, new AbortController().signal).then(story => {
      prepareSceneImage(story, 0)
      return story
    }).catch(error => {
      if (requests.get(key) === request) requests.delete(key)
      throw error
    })
    requests.set(key, request)
    if (requests.size > 8) {
      const oldest = requests.keys().next()
      if (!oldest.done) requests.delete(oldest.value)
    }
    return request
  }

  async function openStory(summary: Summary, point: OrbFocus, trigger?: HTMLElement | null) {
    readerRequest.current?.abort()
    const controller = new AbortController()
    readerRequest.current = controller
    opener.current = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null)
    setNotice('')
    setFocus(point)
    setOverlay('reader')
    try {
      const story = await prepareStory(summary.id)
      if (controller.signal.aborted) return
      setStoryLink(story.id)
      setReader({ story, audience: audienceOf(story) })
    } catch {
      if (!controller.signal.aborted) {
        closeReader()
        setNotice('readError')
        retryConnection(true)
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
      setNotice('invalidLink')
    }
  })

  function closeReader() {
    if (closeTimer.current !== undefined) return
    readerRequest.current?.abort()
    setClosing(true)
    setStoryLink(null)
    const delay = readerCloseDelay()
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

  function openDirectoryStory(story: Summary) {
    const index = filtered.indexOf(story)
    const slot = index >= 0 ? index : all.indexOf(story)
    const destination = Math.floor(slot / ornamentsPerPage)
    if (index < 0) setFilter('todas')
    setPage(destination)
    const ornament = document.getElementById('ornament-' + story.id)
    void openStory(story, focusSphere(ornament, ornamentColor(slot)), directoryTrigger.current)
  }

  function selectFilter(value: AudienceFilter) {
    if (value === filter) return
    setFilter(value)
    setPage(0)
  }

  async function addStory(input: StoryInput, onSave: (illustrations: boolean) => void) {
    if (status !== 'live') throw new Error(t.disabled)
    const controller = new AbortController()
    writerRequest.current = controller
    try {
      const story = await createStory(base, input, language, controller.signal, onSave)
      if (controller.signal.aborted) return
      prepareSceneImage(story, 0)
      setApiStories((current) => [...current, story].sort((first, second) => first.tree_slot - second.tree_slot))
      setFilter('todas')
      setPage(Math.floor(all.filter((item) => item.tree_slot < story.tree_slot).length / ornamentsPerPage))
      setStoryLink(story.id)
      opener.current = document.getElementById('create-ornament')
      setFocus(focusSphere(null, story.ornament_color))
      setReader({ story, audience: audienceOf(story) })
      setOverlay('reader')
    } catch (error) {
      if (!controller.signal.aborted) retryConnection(true)
      throw error
    } finally {
      if (writerRequest.current === controller) writerRequest.current = null
    }
  }

  const connectionStatus = <>
    <span className={'connection-dot ' + status} aria-hidden="true" />
    <span className="connection-label">{t[status]}</span>
    <span className="connection-compact" aria-hidden="true">{t.connectionCompact[status]}</span>
  </>

  return (
    <LanguageContext.Provider value={language}>
    <div className="app-shell" data-overlay-open={overlay !== null}>
      <header className="main-header w-full">
        <div className="header-inner">
          <a className="brand" href={window.location.pathname} aria-label={t.home}>
            <img className="brand-icon" src={import.meta.env.BASE_URL + 'favicon.svg'} alt="" width={35} height={35} />
            <strong>LuxPine</strong>
          </a>
          <div className="header-actions">
            {canChangeApi ? (
              <button type="button" className="connection-button" onClick={() => showOverlay('connection')} title={t.changeApi}>
                {connectionStatus}<ChevronDown size={13} aria-hidden="true" />
              </button>
            ) : status === 'unavailable' ? (
              <button type="button" className="connection-button" onClick={() => retryConnection()} title={t.retry}>
                {connectionStatus}
              </button>
            ) : <span className="connection-button connection-status" role="status">{connectionStatus}</span>}
            <button type="button" id="create-ornament" className="button-gold create-button" disabled={status !== 'live'}
              aria-describedby={status !== 'live' ? 'create-unavailable' : undefined} onClick={() => showOverlay('create')}>
              <Plus size={19} strokeWidth={2} aria-hidden="true" /><span>{t.createAction}</span>
            </button>
          </div>
        </div>
        <div className="filter-hud">
          <div className="filters" role="group" aria-label={t.filters}>
            {filters.map((option) => (
              <button type="button" key={option} aria-pressed={filter === option}
                onClick={() => selectFilter(option)}>
                {option === 'grandes' ? t.directoryAdults : t[option]}
              </button>
            ))}
          </div>
          <LanguageSwitch onChange={changeLanguage} />
        </div>
        <div className="intro-hud">
          <div className="intro-line">
            <p>{t.introSubtitle}</p>
            <button ref={introHelp} type="button" className="intro-help" aria-label={t.introHelp}
              aria-controls="luxpine-intro" aria-expanded={introVisible}
              onClick={() => setIntro(!introVisible)}>?</button>
          </div>
          <aside id="luxpine-intro" className="intro-card" aria-label={t.introHelp} hidden={!introVisible}>
            <p>{t.introIdea} <a className="asi-one-link" href={asiOneUrl} target="_blank" rel="noopener noreferrer">
              {t.introAgent} <span aria-hidden="true">↗</span>
            </a>.</p>
            <p>{t.introOrnament}</p>
            <button type="button" className="intro-close" aria-label={t.introDismiss} onClick={() => {
              setIntro(false)
              introHelp.current?.focus()
            }}><X size={14} aria-hidden="true" /></button>
          </aside>
        </div>
      </header>

      <main aria-label={t.main}>
        <WinterScene stories={visible} focus={focus} zoomed={overlay === 'reader' && !closing}
          filter={filter} selectedStoryId={overlay === 'reader' ? reader?.story.id : undefined}
          directoryOpen={overlay === 'directory'} onDirectory={(button) => {
            directoryTrigger.current = button
            showOverlay('directory')
          }}
          onPrepare={(id) => { void prepareStory(id).catch(() => {}) }} onSelect={(story, point) => void openStory(story, point)}
          page={currentPage} pageCount={pageCount} onPage={setPage}>
          {status === 'checking' && (
            <div className="empty-scene scene-message">
              <p role="status"><LoaderCircle className="spin" size={17} aria-hidden="true" /> {t.loading}</p>
              <p className="load-counter" aria-hidden="true">{elapsed} s</p>
              {elapsed >= 3 && <p>{t.waking}</p>}
              <p id="create-unavailable">{t.disabled}</p>
            </div>
          )}
          {status === 'unavailable' && (
            <div className="empty-scene scene-message">
              <p role="alert">{t.loadError}</p>
              <p id="create-unavailable">{t.disabled}</p>
              <button type="button" className="button-muted" onClick={() => retryConnection()}>{t.retry}</button>
            </div>
          )}
          {status === 'live' && !visible.length && (
            <p className="empty-scene" role="status">{t.soon}</p>
          )}
        </WinterScene>
        {status === 'live' && visible.length > 0 && (
          <div className="experience-meta">
            <p role="status"><Snowflake size={15} aria-hidden="true" /> {t.count(filtered.length)}</p>
          </div>
        )}
        {notice && <p className="notice" role="alert"><CircleAlert size={17} />{t[notice]}</p>}
      </main>

      <MusicToggle />
      {overlay === 'connection' && <ConnectionDialog base={base} onSave={connect} onClose={() => setOverlay(null)} />}
      {overlay === 'create' && <CreateDialog onCreate={addStory} onClose={() => setOverlay(null)} />}
      {overlay === 'directory' && <StoryDirectory base={base} stories={all} treeStories={filtered} status={status}
        onClose={() => setOverlay(null)} onSelect={openDirectoryStory} onLanguageChange={changeLanguage} />}
      {overlay === 'reader' && focus && <StoryDialog reader={reader} base={base} focus={focus} closing={closing}
        onClose={closeReader} onLanguageChange={changeLanguage} onTranslated={rememberTranslation} />}
    </div>
    </LanguageContext.Provider>
  )
}
