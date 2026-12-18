import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, FormEvent, ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Check, LoaderCircle, Plug, Sparkles, X } from 'lucide-react'
import { apiAddress } from './api'
import { useCopy } from './i18n'
import { displayStoryText, tones } from './stories'
import type { Audience, Story, StoryInput, Tone } from './stories'
import { orbStyle, safeColor } from './WinterScene'
import type { OrbFocus } from './WinterScene'
import storyArt from './assets/story-scenes.png'

const audiences: Audience[] = ['infantil', 'grandes']
const artworkPanels = [[0, 312], [312, 310], [622, 319]]

function Dialog({ children, title, onClose, className = '', locked = false }: {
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

export function CreateDialog({ onCreate, onClose }: { onCreate: (input: StoryInput) => Promise<void>; onClose: () => void }) {
  const t = useCopy()
  const [title, setTitle] = useState('')
  const [idea, setIdea] = useState('')
  const [tone, setTone] = useState<Tone>('Mágico')
  const [audience, setAudience] = useState<Audience>('infantil')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!idea.trim() || pending) return
    setPending(true)
    setError(false)
    try {
      await onCreate({ title: title.trim(), idea: idea.trim(), tone, audience })
    } catch {
      setError(true)
      setPending(false)
    }
  }

  return (
    <Dialog title={t.create} onClose={onClose} locked={pending} className="create-dialog">
      <div className="dialog-emblem"><Sparkles size={22} /></div>
      <h2>{t.create}</h2>
      <p className="dialog-intro">{t.createIntro}</p>
      <form onSubmit={(event) => void submit(event)} className="dialog-form">
        <label htmlFor="story-title">{t.title} <span>({t.optional})</span></label>
        <input id="story-title" value={title} maxLength={100} placeholder={t.titlePlaceholder} autoFocus
          onChange={(event) => setTitle(event.target.value)} disabled={pending} />
        <label htmlFor="story-idea">{t.idea}</label>
        <textarea id="story-idea" value={idea} required maxLength={950} rows={3}
          placeholder={t.ideaPlaceholder} onChange={(event) => setIdea(event.target.value)} disabled={pending} />
        <fieldset className="choice-field" disabled={pending}>
          <legend>{t.tone}</legend>
          <div className="form-choices">
            {tones.map((option) => <label key={option}><input type="radio" name="tone" checked={option === tone} onChange={() => setTone(option)} /><span>{t.tones[option]}</span></label>)}
          </div>
        </fieldset>
        <fieldset className="choice-field" disabled={pending}>
          <legend>{t.audience}</legend>
          <div className="form-choices">
            {audiences.map((option) => <label key={option}><input type="radio" name="audience" checked={option === audience} onChange={() => setAudience(option)} /><span>{t[option]}</span></label>)}
          </div>
        </fieldset>
        {error && <p className="form-error" role="alert">{t.writeError}</p>}
        <button className="button-gold" type="submit" disabled={pending || !idea.trim()}>
          {pending ? <LoaderCircle size={18} className="spin" /> : <Sparkles size={18} />}
          {pending ? t.writing : t.hang}
        </button>
      </form>
    </Dialog>
  )
}

export const orbTransitionMs = 780

export function StoryDialog({ reader, focus, closing, onClose }: {
  reader: { story: Story; audience: Audience } | null; focus: OrbFocus; closing: boolean; onClose: () => void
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
    <dialog ref={dialog} aria-label={reader ? displayStoryText(reader.story.title) : t.opening}
      className={'story-portal' + (entered && !closing ? ' is-open' : '')}
      style={{ ...orbStyle(focus), '--orb-duration': orbTransitionMs + 'ms' } as CSSProperties}
      onCancel={(event) => { event.preventDefault(); onClose() }}>
      <div className="portal-interior">
        {reader
          ? <StoryReader key={reader.story.id} {...reader} onClose={onClose} />
          : <div className="portal-loading" role="status"><LoaderCircle className="spin" size={24} /> {t.opening}</div>}
      </div>
      <div className="portal-glass" aria-hidden="true" />
      <button type="button" className="icon-button portal-close" aria-label={t.close} onClick={onClose} disabled={closing}><X size={22} /></button>
    </dialog>
  )
}

function StoryReader({ story, audience, onClose }: { story: Story; audience: Audience; onClose: () => void }) {
  const t = useCopy()
  const [index, setIndex] = useState(0)
  const scrollArea = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { if (scrollArea.current) scrollArea.current.scrollTop = 0 }, [index])
  const scene = story.scenes[index]
  const last = index === story.scenes.length - 1
  const palette = {
    '--scene-ink': safeColor(story.palette[0] || '#152b39'),
    '--scene-light': safeColor(story.palette[1] || story.ornament_color),
  } as CSSProperties
  const [panelTop, panelHeight] = artworkPanels[(story.tree_slot - 1 + index) % artworkPanels.length]
  return (
    <div className="reader" style={palette} onKeyDown={(event) => {
      if (event.key === 'ArrowLeft' && index > 0) setIndex(index - 1)
      if (event.key === 'ArrowRight' && !last) setIndex(index + 1)
    }}>
      <svg className="reader-art" role="img" aria-label={displayStoryText(scene.visual_cue)}
        viewBox={`0 ${panelTop} 1672 ${panelHeight}`} preserveAspectRatio="xMidYMid slice">
        <image href={storyArt} width={1672} height={941} />
      </svg>
      <section className="reader-sheet">
        <div className="reader-scroll" ref={scrollArea} tabIndex={0}>
          <div className="reader-titles">
            <span className="story-tag">{t[audience]} <span aria-hidden="true">·</span> {displayStoryText(story.theme)}</span>
            <h2>{displayStoryText(story.title)}</h2>
          </div>
          <div className="reader-content" aria-live="polite">
            <div className="scene-heading"><span>{t.scene(index + 1, story.scenes.length)}</span><span>{displayStoryText(scene.mood)}</span></div>
            <p className="scene-text">{displayStoryText(scene.narrative_text)}</p>
          </div>
        </div>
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
