import { useContext, useEffect, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Snowflake } from 'lucide-react'
import type { AudienceFilter, Summary } from './stories'
import { displayStoryText } from './stories'
import { LanguageContext, useCopy } from './i18n'
import city from './assets/winter-village.png'
import tree from './assets/winter-tree.png'
import { Crossing } from './WinterWalkers'

const branchRows = [
  [[50, 25.5]],
  [[39, 37.5], [61, 38.4]],
  [[30, 49.8], [50, 50.4], [70, 51.1]],
  [[22, 62.1], [40.7, 62.8], [59.3, 63.1], [78, 63.8]],
  [[17, 75.5], [39, 75], [61, 75.7], [83, 76.6]],
] as const

export const ornamentPalette = {
  crimson: '#a52038',
  brick: '#983c32',
  emerald: '#147651',
  leaf: '#52782e',
  lime: '#81962d',
  sky: '#287eb1',
  cobalt: '#2e52ab',
  violet: '#6b2d97',
  gold: '#c18a28',
  champagne: '#c6a260',
}

const pageColors = [
  ['crimson', 'cobalt', 'emerald', 'violet', 'brick', 'champagne', 'sky', 'lime', 'sky', 'leaf', 'gold', 'violet', 'champagne', 'sky'],
  ['violet', 'lime', 'champagne', 'brick', 'sky', 'emerald', 'gold', 'violet', 'crimson', 'champagne', 'cobalt', 'leaf', 'cobalt', 'crimson'],
  ['brick', 'gold', 'violet', 'sky', 'leaf', 'sky', 'crimson', 'gold', 'violet', 'emerald', 'lime', 'cobalt', 'crimson', 'champagne'],
  ['emerald', 'champagne', 'cobalt', 'crimson', 'violet', 'leaf', 'champagne', 'sky', 'gold', 'brick', 'crimson', 'lime', 'violet', 'cobalt'],
] as const satisfies readonly (readonly (keyof typeof ornamentPalette)[])[]

export const ornamentsPerPage = branchRows.flat().length
export type OrbFocus = { x: number; y: number; radius: number; color: string }

export function ornamentColor(index: number) {
  const page = Math.floor(index / ornamentsPerPage)
  return ornamentPalette[pageColors[page % pageColors.length][index % ornamentsPerPage]]
}

function branchPositions(count: number) {
  let offset = 0
  return branchRows.flatMap((row) => {
    const occupied = row.slice(0, Math.max(0, count - offset))
    offset += row.length
    if (!occupied.length) return []
    // Center a partial row using the same spacing as a full one.
    const shift = 50 - (occupied[0][0] + occupied[occupied.length - 1][0]) / 2
    return occupied.map(([x, y]) => ({ x: x + shift, y }))
  })
}

const snowflakes = Array.from({ length: 42 }, (_, index) => ({
  x: (index * 37.91 + 11) % 100,
  y: (index * 15.07 + 17) % 100,
  size: 1.2 + index % 5 * 0.55,
  speed: 11 + index % 8 * 2.4,
  delay: -(index * 3.79 % 29),
}))

const twinkles = [[48, 22], [55, 30], [43, 38], [57, 44], [40, 48], [53, 50], [62, 54], [39, 60], [51, 68], [65, 66], [33, 75], [55, 78], [42, 77], [64, 80]]

const chimneys = [
  { x: 19.85, y: 16.6, wind: -1 },
  { x: 88.64, y: 16.0, wind: 1 },
]

function ChimneySmoke() {
  return (
    <div className="chimney-smoke" aria-hidden="true">
      {chimneys.map(({ x, y, wind }) => (
        <div key={x} className="chimney-mouth" style={{ left: x + '%', top: y + '%', '--wind': wind } as CSSProperties}>
          {[0, 1, 2, 3].map((puff) => (
            <i key={puff} style={{ animationDelay: -(puff * 2.8 + (wind > 0 ? 1.3 : 0)) + 's' }} />
          ))}
        </div>
      ))}
    </div>
  )
}

function holidayCountdown(now: Date) {
  const year = now.getFullYear()
  const christmas = new Date(year, 11, 25)
  if (now.getMonth() === 11 && now.getDate() === 25) return null
  const target = now < christmas ? christmas : new Date(year + 1, 11, 25)
  const hours = Math.ceil((target.getTime() - now.getTime()) / 3600000)
  return { days: Math.floor(hours / 24), hours: hours % 24 }
}

function Countdown() {
  const t = useCopy()
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  const time = holidayCountdown(now)
  return (
    <div className={'countdown-sign' + (time ? '' : ' is-christmas')}>
      <div className="sign-plate">
        <span className="sign-title"><Snowflake size={11} aria-hidden="true" /> {t.christmas}</span>
        <strong>{time ? <>{time.days}<small> {t.days}</small><span> · </span>{time.hours}<small> {t.hours}</small></> : t.merry}</strong>
      </div>
    </div>
  )
}

export function safeColor(color: string, fallback = '#dca954') {
  return CSS.supports('color', color) ? color : fallback
}

export function focusSphere(element: HTMLElement | null, color: string): OrbFocus {
  const glass = element?.querySelector<HTMLElement>('.ornament-glass')
  if (glass) {
    const rect = glass.getBoundingClientRect()
    const visibleColor = element?.style.getPropertyValue('--ornament') || color
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, radius: glass.offsetWidth / 2, color: safeColor(visibleColor) }
  }
  return { x: window.innerWidth / 2, y: window.innerHeight * 0.48, radius: 14, color: safeColor(color) }
}

export function orbStyle(focus: OrbFocus) {
  return {
    '--orb-x': focus.x + 'px',
    '--orb-y': focus.y + 'px',
    '--orb-radius': focus.radius + 'px',
    '--orb-color': focus.color,
  } as CSSProperties
}

interface SceneProps {
  stories: Summary[]
  focus: OrbFocus | null
  zoomed: boolean
  filter: AudienceFilter
  selectedStoryId?: string
  directoryOpen: boolean
  onDirectory: (button: HTMLButtonElement) => void
  onSelect: (story: Summary, focus: OrbFocus) => void
  onPrepare: (id: string) => void
  page: number
  pageCount: number
  onPage: (page: number) => void
  children?: ReactNode
}

export function WinterScene({ stories, focus, zoomed, filter, selectedStoryId, directoryOpen, onDirectory, onSelect, onPrepare, page, pageCount, onPage, children }: SceneProps) {
  const t = useCopy()
  const language = useContext(LanguageContext)
  const positions = branchPositions(stories.length)
  return (
    <section className="winter-frame" aria-label={t.tree}>
      <div className="winter-window">
        <div
          className={'winter-world' + (zoomed ? ' is-zoomed' : '')}
          style={focus ? orbStyle(focus) : undefined}
        >
          <div className="winter-stage">
            <img className="winter-image" src={city} alt="" width={1672} height={941} fetchPriority="high" />
            <i className="shooting-star" aria-hidden="true" />
            <ChimneySmoke />
            <Crossing />
            <div className="tree-stage">
              <img className="tree-image" src={tree} alt="" fetchPriority="high" />
              <div className="ambient-light" aria-hidden="true">
                {twinkles.map(([left, top], index) => (
                  <i key={index} style={{ left: left + '%', top: top + '%', animationDelay: -(index * 0.71) + 's' }} />
                ))}
              </div>
              <button className="tree-directory-button" type="button" aria-label={t.openDirectory}
                aria-haspopup="dialog" aria-expanded={directoryOpen} onClick={event => onDirectory(event.currentTarget)}>
                <span className="tree-directory-hint" aria-hidden="true">{t.searchStories}</span>
              </button>
              <div className="ornaments" key={filter + ':' + page}>
                {stories.map((story, index) => {
                  const { x, y } = positions[index]
                  const title = displayStoryText(story.translated_titles?.[language] ?? story.title)
                  const style = {
                    left: x + '%', top: y + '%',
                    '--ornament': ornamentColor(page * ornamentsPerPage + index),
                  } as CSSProperties
                  return (
                    <button className="ornament-button" id={'ornament-' + story.id} key={story.id} style={style} type="button"
                      aria-haspopup="dialog" aria-expanded={selectedStoryId === story.id}
                      onFocus={() => onPrepare(story.id)} onPointerEnter={(event) => { if (event.pointerType === 'mouse') onPrepare(story.id) }}
                      onClick={(event) => onSelect(story, focusSphere(event.currentTarget, story.ornament_color))} aria-label={t.read(title)}>
                      <span aria-hidden="true" className="ornament-glass" />
                      <span className="ornament-title" aria-hidden="true">{title}</span>
                    </button>
                  )
                })}
              </div>
            </div>
            <Crossing front />
            <Countdown />
            <div className="snow" aria-hidden="true">
              {snowflakes.map((flake, index) => (
                <i key={index} style={{ left: flake.x + '%', top: flake.y + '%', width: flake.size, height: flake.size, animationDuration: flake.speed + 's', animationDelay: flake.delay + 's' }} />
              ))}
            </div>
          </div>
        </div>
        {children}
        {pageCount > 1 && (
          <nav className="scene-pagination" aria-label={t.pages}>
            <button className="icon-button" disabled={page === 0} onClick={() => onPage(page - 1)} aria-label={t.prevPage}><ArrowLeft size={16} /></button>
            <span>{page + 1} / {pageCount}</span>
            <button className="icon-button" disabled={page === pageCount - 1} onClick={() => onPage(page + 1)} aria-label={t.nextPage}><ArrowRight size={16} /></button>
          </nav>
        )}
      </div>
    </section>
  )
}
