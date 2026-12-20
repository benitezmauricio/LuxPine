import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, FormEvent, ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Check, LoaderCircle, Plug, Sparkles, X } from 'lucide-react'
import { apiAddress, translateStory } from './api'
import { asiOneUrl } from './asiOne'
import { LanguageContext, originalLanguageLabel, useCopy } from './i18n'
import type { Language } from './i18n'
import { LanguageSwitch } from './LanguageSwitch'
import { prepareSceneImage, scenePanel, storyArt } from './sceneArtwork'
import { storyLabel } from './storyLabels'
import { displayStoryText, themesByAudience } from './stories'
import type { Audience, Story, StoryInput, ThemePreset, Translation } from './stories'
import { orbStyle, ornamentPalette, safeColor } from './WinterScene'
import type { OrbFocus } from './WinterScene'

const audiences: Audience[] = ['infantil', 'grandes']
const previewAmber = '#85501e'
const previewColors: Record<ThemePreset, string> = {
  magical: ornamentPalette.violet,
  adventure: ornamentPalette.emerald,
  friendship: ornamentPalette.crimson,
  funny: ornamentPalette.leaf,
  nostalgic: previewAmber,
  mystery: ornamentPalette.cobalt,
}
const customPreviewColors = Object.values(previewColors)

function previewColor(themeChoice: ThemePreset | 'custom' | null, theme: string) {
  if (themeChoice !== 'custom') return themeChoice ? previewColors[themeChoice] : previewAmber
  if (!theme) return previewAmber
  let hash = 0
  for (const letter of theme.toLowerCase()) hash = (Math.imul(hash, 31) + letter.charCodeAt(0)) >>> 0
  return customPreviewColors[hash % customPreviewColors.length]
}

export function Dialog({ children, title, onClose, className = '', locked = false }: {
  children: ReactNode; title: string; onClose: () => void; className?: string; locked?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const t = useCopy()
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])

  return (
    <dialog ref={dialog} aria-label={title} className={'dialog ' + className}
      onCancel={(event) => { event.preventDefault(); if (!locked) onClose() }}
      onClick={(event) => { if (event.target === event.currentTarget && !locked) onClose() }}>
      <div className="dialog-panel">
        <button type="button" className="icon-button dialog-close" aria-label={t.close} onClick={onClose} disabled={locked}><X size={20} /></button>
        {children}
      </div>
    </dialog>
  )
}

export function ConnectionDialog({ base, onSave, onClose }: { base: string; onSave: (value: string) => void; onClose: () => void }) {
  const t = useCopy()
  const [address, setAddress] = useState(base)
  const [error, setError] = useState(false)
  function submit(event: FormEvent) {
    event.preventDefault()
    try {
      onSave(apiAddress(address))
    } catch {
      setError(true)
    }
  }
  return (
    <Dialog title={t.connection} onClose={onClose}>
      <div className="dialog-emblem"><Plug size={22} /></div>
      <h2>{t.connection}</h2>
      <p className="dialog-intro">{t.connectionIntro}</p>
      <form onSubmit={submit} className="dialog-form">
        <label htmlFor="address">{t.apiUrl}</label>
        <input id="address" value={address} type="url" required autoFocus placeholder="http://localhost:8000"
          onChange={(event) => { setAddress(event.target.value); setError(false) }} />
        {error && <p className="form-error" role="alert">{t.invalidUrl}</p>}
        <button className="button-gold" type="submit"><Plug size={17} /> {t.testConnection}</button>
      </form>
    </Dialog>
  )
}

export function CreateDialog({ onCreate, onClose }: {
  onCreate: (input: StoryInput, onSave: (illustrations: boolean) => void) => Promise<void>; onClose: () => void
}) {
  const t = useCopy()
  const language = useContext(LanguageContext)
  const [title, setTitle] = useState('')
  const [idea, setIdea] = useState('')
  const [themeChoice, setThemeChoice] = useState<ThemePreset | 'custom' | null>(null)
  const [customTheme, setCustomTheme] = useState('')
  const [audience, setAudience] = useState<Audience>('infantil')
  const [phase, setPhase] = useState<'writing' | 'illustrating' | 'saving' | null>(null)
  const pending = phase !== null
  const [error, setError] = useState(false)
  const isCustom = themeChoice === 'custom'
  const theme = isCustom ? customTheme.trim().replace(/\s+/g, ' ').replace(/[\p{P}\s]+$/u, '')
    : themeChoice ? t.themes[themeChoice] : ''
  const invalidTheme = theme.length > 28 || theme.split(' ').length > 3
  const canSubmit = Boolean(idea.trim() && theme && !invalidTheme && !pending)
  const previewStyle = { '--preview-color': previewColor(themeChoice, theme) } as CSSProperties

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!canSubmit) return
    setPhase('writing')
    setError(false)
    try {
      await onCreate({
        title: title.trim(), idea: idea.trim(), theme,
        tone: themeChoice && themeChoice !== 'custom' && themeChoice !== 'friendship' && themeChoice !== 'mystery' ? themeChoice : undefined,
        audience,
      },
        illustrations => setPhase(illustrations ? 'illustrating' : 'saving'))
    } catch {
      setError(true)
      setPhase(null)
    }
  }

  return (
    <Dialog title={t.create} onClose={onClose} locked={pending} className="create-dialog">
      <header className="create-hero" style={previewStyle}>
        <div className="create-hero-copy">
          <h2>{t.create}</h2>
          <p className="dialog-intro">{t.createIntro}</p>
          <p className="create-language">{t.storyLanguage} <strong lang={language}>{language.toUpperCase()}</strong></p>
        </div>
        <div className="create-hero-preview" aria-hidden="true">
          <div className="create-hero-ornament" data-pending={pending}>
            <div className="create-hero-glass" />
          </div>
          {title.trim() && <span className="ornament-title">{title.trim()}</span>}
        </div>
      </header>
      <form onSubmit={(event) => void submit(event)} className="dialog-form">
        <label htmlFor="story-title">{t.title} <span>({t.optional})</span></label>
        <input id="story-title" value={title} maxLength={100} placeholder={t.titlePlaceholder} autoFocus
          onChange={(event) => setTitle(event.target.value)} disabled={pending} />
        <label htmlFor="story-idea">{t.idea}</label>
        <textarea id="story-idea" value={idea} required maxLength={950} rows={3}
          placeholder={t.ideaPlaceholder} onChange={(event) => setIdea(event.target.value)} disabled={pending} />
        <fieldset className="choice-field" disabled={pending}>
          <legend>{t.audience}</legend>
          <div className="form-choices">
            {audiences.map((option) => <label key={option}><input type="radio" name="audience" checked={option === audience} onChange={() => {
              setAudience(option)
              if (themeChoice && themeChoice !== 'custom' && !themesByAudience[option].includes(themeChoice)) setThemeChoice(null)
            }} /><span>{t[option]}</span></label>)}
          </div>
        </fieldset>
        <fieldset className="choice-field" disabled={pending}>
          <legend>{t.theme}</legend>
          <div className="form-choices">
            {themesByAudience[audience].map((option) => <label key={option}><input type="radio" name="theme" checked={option === themeChoice} onChange={() => setThemeChoice(option)} /><span>{t.themes[option]}</span></label>)}
            <button className="custom-theme-toggle" type="button" aria-expanded={isCustom}
              aria-controls="custom-story-theme" onClick={() => setThemeChoice(isCustom ? null : 'custom')}>
              {t.customThemeChip}
            </button>
          </div>
        </fieldset>
        <div className="custom-theme-field" id="custom-story-theme" hidden={!isCustom}>
          {isCustom && <>
            <input aria-label={t.customTheme} placeholder={t.themePlaceholder} value={customTheme} autoFocus
              required maxLength={28} disabled={pending} aria-describedby="custom-theme-hint" aria-invalid={invalidTheme}
              onChange={(event) => setCustomTheme(event.target.value)} />
            <div className="custom-theme-hint">
              <small id="custom-theme-hint" className={invalidTheme ? 'form-error' : undefined}>{t.themeHint}</small>
              <small>{customTheme.length}/28</small>
            </div>
          </>}
        </div>
        {error && <p className="form-error" role="alert">{t.writeError}</p>}
        {phase && (
          <div className="create-progress">
            <p className="dialog-progress" role="status">{t[phase]}</p>
            <div className="create-progress-track" data-phase={phase} role="progressbar"
              aria-label={t.creationProgress} aria-valuemin={0} aria-valuemax={2}
              aria-valuenow={phase === 'writing' ? 0 : 1} aria-valuetext={t[phase]}>
              <span /><span />
            </div>
          </div>
        )}
        <button className="button-gold" type="submit" disabled={!canSubmit}>
          {pending ? <LoaderCircle size={18} className="spin" /> : <Sparkles size={18} />}
          {t.hang}
        </button>
      </form>
      <p className="create-chat">{t.createChat}{' '}
        <a className="asi-one-link" href={asiOneUrl} target="_blank" rel="noopener noreferrer">
          {t.openAgent} <span aria-hidden="true">↗</span>
        </a>{' '}{t.agentAccount}
      </p>
    </Dialog>
  )
}

type TranslationHandler = (id: string, language: Language, translation: Translation) => void

export const orbTransitionMs = 780
const mobileOrbTransitionMs = 180

export function readerCloseDelay() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 0
  return window.matchMedia('(max-width: 768px), (hover: none) and (pointer: coarse)').matches
    ? mobileOrbTransitionMs : orbTransitionMs
}

export function StoryDialog({ reader, base, focus, closing, onClose, onLanguageChange, onTranslated }: {
  reader: { story: Story; audience: Audience } | null; base: string; focus: OrbFocus; closing: boolean; onClose: () => void
  onLanguageChange: (language: Language) => void; onTranslated: TranslationHandler
}) {
  const t = useCopy()
  const dialog = useRef<HTMLDialogElement>(null)
  const [entered, setEntered] = useState(false)
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    let secondFrame = 0
    const firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => setEntered(true))
    })
    return () => {
      window.cancelAnimationFrame(firstFrame)
      window.cancelAnimationFrame(secondFrame)
      element.close()
    }
  }, [])

  return (
    <dialog ref={dialog} aria-label={reader ? undefined : t.opening} aria-labelledby={reader ? 'story-reader-title' : undefined}
      className={'story-portal' + (closing ? ' is-closing' : entered ? ' is-open' : '')}
      style={{ ...orbStyle(focus), '--orb-duration': orbTransitionMs + 'ms', '--mobile-orb-duration': mobileOrbTransitionMs + 'ms' } as CSSProperties}
      onCancel={(event) => { event.preventDefault(); onClose() }}>
      <div className="portal-interior">
        {reader
          ? <StoryReader key={reader.story.id} {...reader} base={base} closing={closing} onClose={onClose} onTranslated={onTranslated} />
          : <div className="portal-loading" role="status"><LoaderCircle className="spin" size={24} /> {t.opening}</div>}
      </div>
      <div className="portal-glass" aria-hidden="true" />
      <div className="portal-language"><LanguageSwitch onChange={onLanguageChange} /></div>
      <button type="button" className="icon-button portal-close" aria-label={t.close} onClick={onClose} disabled={closing}><X size={22} /></button>
    </dialog>
  )
}

function SceneArt({ story, index, description }: { story: Story; index: number; description: string }) {
  const [failed, setFailed] = useState(false)
  const url = story.scenes[index].image_url
  if (url && !failed) {
    return <img className="reader-art" src={url} alt={description} onError={() => setFailed(true)} />
  }
  return (
    <svg className="reader-art" role="img" aria-label={description}
      viewBox={scenePanel(story, index)} preserveAspectRatio="xMidYMid slice">
      <image href={storyArt} width={1672} height={941} />
    </svg>
  )
}

function StoryReader({ story, base, audience, closing, onClose, onTranslated }: {
  story: Story; base: string; audience: Audience; closing: boolean; onClose: () => void; onTranslated: TranslationHandler
}) {
  const t = useCopy()
  const language = useContext(LanguageContext)
  const [index, setIndex] = useState(0)
  const [retry, setRetry] = useState(0)
  const [failedLanguage, setFailedLanguage] = useState<Language | null>(null)
  const original = story.language
  const translation = original !== language ? story.translations?.[language] : undefined
  const needsTranslation = Boolean(original && original !== language && !translation)
  const translationError = needsTranslation && failedLanguage === language
  const { id } = story
  const initialStory = useRef(story)
  const scrollArea = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { if (scrollArea.current) scrollArea.current.scrollTop = 0 }, [index])
  useEffect(() => {
    const timer = window.setTimeout(() => {
      prepareSceneImage(initialStory.current, 1)
      prepareSceneImage(initialStory.current, 2)
    }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : orbTransitionMs)
    return () => window.clearTimeout(timer)
  }, [])
  useEffect(() => {
    if (!needsTranslation || closing) return
    const controller = new AbortController()
    setFailedLanguage(null)
    queueMicrotask(() => {
      if (controller.signal.aborted) return
      void translateStory(base, id, language, controller.signal).then(translated => {
        if (!controller.signal.aborted) onTranslated(id, language, translated)
      }).catch(() => {
        if (!controller.signal.aborted) setFailedLanguage(language)
      })
    })
    return () => controller.abort()
  }, [base, closing, id, language, needsTranslation, onTranslated, retry])

  const reading = translation ?? story
  const theme = displayStoryText(reading.theme)
  const scene = reading.scenes[index]
  const last = index === story.scenes.length - 1
  const palette = {
    '--scene-ink': safeColor(story.palette[0] || '#152b39'),
    '--scene-light': safeColor(story.palette[1] || story.ornament_color),
  } as CSSProperties
  return (
    <div className="reader" style={palette} onKeyDown={(event) => {
      if (event.key === 'ArrowLeft' && index > 0) setIndex(index - 1)
      if (event.key === 'ArrowRight' && !last) setIndex(index + 1)
    }}>
      <SceneArt key={index} story={story} index={index} description={displayStoryText(scene.visual_cue)} />
      <section className="reader-sheet">
        <div className="reader-scroll" ref={scrollArea} tabIndex={0}>
          <div className="reader-titles">
            <span className="story-tag">{t[audience]} <span aria-hidden="true">·</span> {original === language || translation ? theme : storyLabel(theme, language)}</span>
            <h2 id="story-reader-title">{displayStoryText(reading.title)}</h2>
          </div>
          <div className="reader-content" aria-live="polite">
            <div className="scene-heading">
              <span>{t.scene(index + 1, story.scenes.length)}</span>
              {original && <span className="reader-origin">{originalLanguageLabel(original, language, Boolean(translation))}</span>}
            </div>
            <p className="scene-text">{displayStoryText(scene.narrative_text)}</p>
          </div>
        </div>
        {needsTranslation && <div className="reader-translation">
          {translationError
            ? <p role="status">{t.translationError}{' '}<button type="button" onClick={() => setRetry(value => value + 1)}>{t.retry}</button></p>
            : <p role="status">{t.translating}</p>}
        </div>}
        <nav className="reader-nav" aria-label={t.scenes}>
          <button className="button-muted" type="button" disabled={index === 0} onClick={() => setIndex(index - 1)}><ArrowLeft size={16} /> {t.previous}</button>
          <div className="scene-dots">
            {story.scenes.map((_, step) => <button key={step} type="button" className={step === index ? 'is-current' : ''} aria-label={t.goScene(step + 1)} aria-current={step === index ? 'step' : undefined} onClick={() => setIndex(step)} />)}
          </div>
          <button className="button-gold" type="button" onClick={last ? onClose : () => setIndex(index + 1)}>
            {last ? <>{t.back} <Check size={16} /></> : <>{t.next} <ArrowRight size={16} /></>}
          </button>
        </nav>
      </section>
    </div>
  )
}
