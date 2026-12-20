import { useContext, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent } from 'react'
import { LanguageContext, useCopy } from './i18n'
import type { Language } from './i18n'

const dragThreshold = 6

type Gesture = { id: number; x: number; y: number; dragging: boolean }

export function LanguageSwitch({ onChange }: { onChange: (language: Language) => void }) {
  const language = useContext(LanguageContext)
  const t = useCopy()
  const gesture = useRef<Gesture | null>(null)
  const suppressClick = useRef(false)
  const [dragProgress, setDragProgress] = useState<number | null>(null)
  const english = language === 'en'
  const activeSide = dragProgress === null ? language : dragProgress < .5 ? 'es' : 'en'

  function position(event: PointerEvent<HTMLButtonElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect()
    // Each stop is centered within its half of the track.
    return Math.max(0, Math.min(1, 2 * (event.clientX - left) / width - .5))
  }

  function startDrag(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0) return
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, dragging: false }
    suppressClick.current = false
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    const current = gesture.current
    if (!current || current.id !== event.pointerId) return
    const horizontal = Math.abs(event.clientX - current.x)
    const vertical = Math.abs(event.clientY - current.y)
    if (!current.dragging && (horizontal < dragThreshold || horizontal <= vertical)) return
    current.dragging = true
    setDragProgress(position(event))
  }

  function clearDrag(pointerId: number) {
    if (gesture.current?.id !== pointerId) return
    gesture.current = null
    setDragProgress(null)
  }

  function finishDrag(event: PointerEvent<HTMLButtonElement>) {
    const current = gesture.current
    if (!current || current.id !== event.pointerId) return
    suppressClick.current = current.dragging || Math.abs(event.clientY - current.y) >= dragThreshold
    clearDrag(event.pointerId)
    if (current.dragging) onChange(position(event) < .5 ? 'es' : 'en')
  }

  return (
    <button type="button" className="language-switch" role="switch" aria-checked={english} aria-label={t.languageSwitch}
      data-side={activeSide} data-dragging={dragProgress !== null}
      style={dragProgress === null ? undefined : { '--switch-position': dragProgress } as CSSProperties}
      onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={finishDrag}
      onPointerCancel={event => clearDrag(event.pointerId)} onLostPointerCapture={event => clearDrag(event.pointerId)}
      onClick={event => {
        if (event.detail > 0 && suppressClick.current) {
          suppressClick.current = false
          return
        }
        onChange(english ? 'es' : 'en')
      }}
      onKeyDown={event => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        event.preventDefault()
        onChange(event.key === 'ArrowLeft' ? 'es' : 'en')
      }}>
      <span lang="es" aria-hidden="true">ES</span>
      <span lang="en" aria-hidden="true">EN</span>
    </button>
  )
}
