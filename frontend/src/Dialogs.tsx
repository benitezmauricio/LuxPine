import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, FormEvent, ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Check, LoaderCircle, Plug, Snowflake, Sparkles, X } from 'lucide-react'
import { apiAddress } from './api'
import { audienceNames, displayStoryText, tones } from './stories'
import type { Audience, Story, StoryInput, Tone } from './stories'
import { orbStyle, safeColor } from './WinterScene'
import type { OrbFocus } from './WinterScene'
import storyArt from './assets/story-scenes.png'

function Dialog({ children, title, onClose, className = '', locked = false }: {
  children: ReactNode; title: string; onClose: () => void; className?: string; locked?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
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
        <button type="button" className="icon-button dialog-close" aria-label="Cerrar" onClick={onClose} disabled={locked}><X size={20} /></button>
        {children}
      </div>
    </dialog>
  )
}

export function ConnectionDialog({ base, onSave, onClose }: { base: string; onSave: (value: string) => void; onClose: () => void }) {
  const [address, setAddress] = useState(base)
  const [error, setError] = useState('')
  function submit(event: FormEvent) {
    event.preventDefault()
    try {
      onSave(apiAddress(address))
    } catch {
      setError('Ingresá una URL válida que empiece con http:// o https://, sin credenciales ni parámetros.')
    }
  }
  return (
    <Dialog title="Conexión con la API" onClose={onClose}>
      <div className="dialog-emblem"><Plug size={22} /></div>
      <h2>Conexión con la API</h2>
      <p className="dialog-intro">Elegí dónde se guardan las esferas. Si la API no responde, podés seguir en modo demo.</p>
      <form onSubmit={submit} className="dialog-form">
        <label htmlFor="address">URL base del backend</label>
        <input id="address" value={address} type="url" required autoFocus placeholder="http://localhost:8000"
          onChange={(event) => { setAddress(event.target.value); setError('') }} />
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button-gold" type="submit"><Plug size={17} /> Probar conexión</button>
      </form>
    </Dialog>
  )
}

export function CreateDialog({ local, onCreate, onClose }: { local: boolean; onCreate: (input: StoryInput) => Promise<void>; onClose: () => void }) {
  const [title, setTitle] = useState('')
  const [idea, setIdea] = useState('')
  const [tone, setTone] = useState<Tone>('Mágico')
  const [audience, setAudience] = useState<Audience>('infantil')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!idea.trim() || pending) return
    setPending(true)
    setError('')
    try {
      await onCreate({ title: title.trim(), idea: idea.trim(), tone, audience })
    } catch {
      setError('No pudimos confirmar el guardado. Cerrá el formulario y revisá el pino antes de volver a intentar.')
      setPending(false)
    }
  }

  return (
    <Dialog title="Crear nueva esfera" onClose={onClose} locked={pending} className="create-dialog">
      <div className="dialog-emblem"><Sparkles size={22} /></div>
      <h2>Crear nueva esfera</h2>
      <p className="dialog-intro">{local ? 'La esfera se guarda en este navegador en modo demo.' : 'Compartí una idea y convertíla en un cuento para el pino.'}</p>
      <form onSubmit={(event) => void submit(event)} className="dialog-form">
        <label htmlFor="story-title">Título <span>(opcional)</span></label>
        <input id="story-title" value={title} maxLength={100} placeholder="La estrella de la plaza" autoFocus
          onChange={(event) => setTitle(event.target.value)} disabled={pending} />
        <label htmlFor="story-idea">Idea del cuento</label>
        <textarea id="story-idea" value={idea} required maxLength={950} rows={3}
          placeholder="Una noche, una estrella cayó en el patio de una casa…" onChange={(event) => setIdea(event.target.value)} disabled={pending} />
        <fieldset className="choice-field" disabled={pending}>
          <legend>Tono</legend>
          <div className="form-choices">
            {tones.map((option) => <label key={option}><input type="radio" name="tone" checked={option === tone} onChange={() => setTone(option)} /><span>{option}</span></label>)}
          </div>
        </fieldset>
        <fieldset className="choice-field" disabled={pending}>
          <legend>Público</legend>
          <div className="form-choices">
            {(Object.keys(audienceNames) as Audience[]).map((option) => <label key={option}><input type="radio" name="audience" checked={option === audience} onChange={() => setAudience(option)} /><span>{audienceNames[option]}</span></label>)}
          </div>
        </fieldset>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button-gold" type="submit" disabled={pending || !idea.trim()}>
          {pending ? <LoaderCircle size={18} className="spin" /> : <Sparkles size={18} />}
          {pending ? 'Creando tu cuento…' : 'Colgar en el pino'}
        </button>
      </form>
    </Dialog>
  )
}

export const orbTransitionMs = 780

export function StoryDialog({ reader, focus, closing, onClose }: {
  reader: { story: Story; audience: Audience } | null; focus: OrbFocus; closing: boolean; onClose: () => void
}) {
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
    <dialog ref={dialog} aria-label={reader ? displayStoryText(reader.story.title) : 'Abriendo cuento'}
      className={'story-portal' + (entered && !closing ? ' is-open' : '')}
      style={{ ...orbStyle(focus), '--orb-duration': orbTransitionMs + 'ms' } as CSSProperties}
      onCancel={(event) => { event.preventDefault(); onClose() }}>
      <div className="portal-interior">
        {reader
          ? <StoryReader key={reader.story.id} {...reader} onClose={onClose} />
          : <div className="portal-loading" role="status"><LoaderCircle className="spin" size={24} /> Abriendo cuento…</div>}
      </div>
      <div className="portal-glass" aria-hidden="true" />
      <button type="button" className="icon-button portal-close" aria-label="Cerrar" onClick={onClose} disabled={closing}><X size={22} /></button>
    </dialog>
  )
}

function StoryReader({ story, audience, onClose }: { story: Story; audience: Audience; onClose: () => void }) {
  const [index, setIndex] = useState(0)
  const scene = story.scenes[index]
  const last = index === story.scenes.length - 1
  const palette = {
    '--scene-ink': safeColor(story.palette[0] || '#152b39'),
    '--scene-light': safeColor(story.palette[1] || story.ornament_color),
  } as CSSProperties
  const artwork = /pueblo|plaza|cas[ai]|ventana/i.test(scene.visual_cue) ? 1
    : /montaña|tren|estación|loma/i.test(scene.visual_cue) ? 2 : index % 3
  return (
    <div className="reader" style={palette} onKeyDown={(event) => {
      if (event.key === 'ArrowLeft' && index > 0) setIndex(index - 1)
      if (event.key === 'ArrowRight' && !last) setIndex(index + 1)
    }}>
      <div className="reader-art" key={index}>
        <div className="reader-artwork" role="img" aria-label={displayStoryText(scene.visual_cue)}
          style={{ backgroundImage: 'url(' + storyArt + ')', backgroundPosition: 'center ' + artwork * 50 + '%' }} />
        <div className="reader-flurries" aria-hidden="true"><Snowflake size={12} /><Snowflake size={17} /><Snowflake size={8} /><Snowflake size={14} /></div>
      </div>
      <section className="reader-sheet">
        <div className="reader-titles">
          <span className="story-tag">{audienceNames[audience]} <span aria-hidden="true">·</span> {displayStoryText(story.theme)}</span>
          <h2>{displayStoryText(story.title)}</h2>
        </div>
        <div className="reader-content" aria-live="polite">
          <div className="scene-heading"><span>Escena {index + 1} de {story.scenes.length}</span><span>{displayStoryText(scene.mood)}</span></div>
          <p className="scene-text" key={index}>{displayStoryText(scene.narrative_text)}</p>
        </div>
        <nav className="reader-nav" aria-label="Escenas del cuento">
          <button className="button-muted" type="button" disabled={index === 0} onClick={() => setIndex(index - 1)}><ArrowLeft size={16} /> Anterior</button>
          <div className="scene-dots">
            {story.scenes.map((_, step) => <button key={step} type="button" className={step === index ? 'is-current' : ''} aria-label={'Ir a la escena ' + (step + 1)} aria-current={step === index ? 'step' : undefined} onClick={() => setIndex(step)} />)}
          </div>
          <button className="button-gold" type="button" onClick={last ? onClose : () => setIndex(index + 1)}>
            {last ? <>Volver al pino <Check size={16} /></> : <>Siguiente <ArrowRight size={16} /></>}
          </button>
        </nav>
      </section>
    </div>
  )
}
