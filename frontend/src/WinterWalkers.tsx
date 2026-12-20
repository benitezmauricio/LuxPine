import type { CSSProperties } from 'react'

const outfits = {
  traveler: { coat: '#263955', edge: '#4d5c76', scarf: '#af654f', hat: 'beanie' },
  neighbor: { coat: '#3c354d', edge: '#66546a', scarf: '#c59265', hat: 'hood' },
  hiker: { coat: '#294445', edge: '#4a6667', scarf: '#a75e65', hat: 'cap' },
  child: { coat: '#633e51', edge: '#885e70', scarf: '#e5a765', hat: 'beanie' },
} as const

type Outfit = keyof typeof outfits
type Group = { members: Outfit[]; direction: 'east' | 'west'; delay: number; duration: number; lantern?: boolean; scale?: number }

const groups: Record<'back' | 'front', Group[]> = {
  back: [
    { members: ['traveler', 'child', 'neighbor'], direction: 'east', delay: -13, duration: 43, lantern: true, scale: 1.12 },
    { members: ['hiker', 'neighbor'], direction: 'west', delay: -24, duration: 47 },
    { members: ['traveler'], direction: 'east', delay: -37, duration: 51, lantern: true },
  ],
  front: [
    { members: ['neighbor', 'hiker'], direction: 'west', delay: -16, duration: 38, lantern: true },
    { members: ['traveler', 'child'], direction: 'east', delay: -12, duration: 41 },
    { members: ['hiker'], direction: 'west', delay: -34, duration: 46 },
  ],
}

function Walker({ outfit, lantern }: { outfit: Outfit; lantern: boolean }) {
  const { coat, edge, scarf, hat } = outfits[outfit]
  const style = { '--coat': coat, '--coat-edge': edge, '--scarf': scarf } as CSSProperties

  return (
    <span className={'person ' + outfit} style={style}>
      <span className="person-shadow" />
      <svg className="person-figure" viewBox="0 0 50 100" fill="none" focusable="false" aria-hidden="true">
        <g className="person-bob">
          <path className="walker-arm far-arm" d="M17 35q-4 7-4 14l-3 12 4 3 7-13 2-13Z" fill="#19283e" />
          <path className="walker-leg far-leg" d="M19 63h9l1 16-3 13 6 2q4 1 2 4H22q-4 0-3-4l2-15-4-13Z" fill="#19273a" />
          <path className="walker-leg near-leg" d="M26 63h9l-1 16 2 13 6 2q3 2 1 4H32q-4 0-4-3l-2-16-4-10Z" fill="#28364d" />
          {hat === 'hood' && <path d="M19 12q0-8 9-8c8 0 12 8 10 15l-3 12-14-3q-5-6-2-16Z" fill="var(--coat-edge)" />}
          <path d="M22 14q3-7 12-3l4 10 3 3-4 2q-1 5-6 5h-4l-3 5-8-6 7-7Z" fill="#a7887d" />
          {hat === 'beanie' && <>
            <path d="M18 17c-2-9 3-13 11-13q8 1 9 13l-1 4-4-2-10 2-4 3Z" fill="var(--coat-edge)" />
            <circle cx="26" cy="4" r="3.4" fill="var(--scarf)" />
            <path d="m18 18 20-2 1 4-20 3Z" fill="var(--coat)" />
          </>}
          {hat === 'cap' && <>
            <path d="M19 21c-3-7 1-15 8-16 8-1 12 6 11 13l-3 2-9 1-1 5-5 1Z" fill="#202d43" />
            <path d="m26 16 13-2 5 2-2 3-16 2Z" fill="var(--coat-edge)" />
          </>}
          <path d="M24 29q8 3 12 10l1 17 3 17q-12 7-29 0l4-17V40q0-8 9-11Z" fill="var(--coat)" stroke="#1d2c44" strokeWidth="1.1" />
          <path d="M18 36q-2 11 0 20l-3 14m15-30 2 27" stroke="var(--coat-edge)" strokeWidth="1.35" strokeLinecap="round" />
          <path d="m20 54-3 5 5 1m7-12h2m-1 6h2m-1 6h2" stroke="var(--coat-edge)" strokeWidth="1.2" strokeLinecap="round" />
          <path d="M20 28q7 3 14 1l2 5-16 2-2-3Z" fill="var(--scarf)" />
          <path className="walker-scarf" d="M22 31q-7 4-16 3l1 4-3 2q12 0 19-5Z" fill="var(--scarf)" />
          <g className="walker-arm near-arm">
            <path d="M31 35q6-1 6 6l-1 10 5 9-4 3-7-11-1-11q-1-5 2-6Z" fill="var(--coat-edge)" stroke="var(--coat)" strokeWidth="1.1" />
            <path d="m36 59 4-2 3 5-2 3-4-1Z" fill="#23324a" />
            {lantern && <>
              <path d="M41 65q2-4 4 2l1 2" stroke="#413536" strokeWidth="1.3" />
              <path className="walker-lantern" d="M40 69h8l-1 8h-6Z" fill="#ffdf98" stroke="#735233" />
              <path d="M40 69h8m-7 9h6" stroke="#493648" strokeWidth="1.2" />
            </>}
          </g>
        </g>
      </svg>
    </span>
  )
}

export function Crossing({ front = false }: { front?: boolean }) {
  return (
    <div className={'crossing ' + (front ? 'crossing-front' : 'crossing-back')} aria-hidden="true">
      {groups[front ? 'front' : 'back'].map(({ members, direction, delay, duration, lantern, scale }, lane) => (
        <div key={delay} className={'walker-group ' + direction}
          style={{ '--lane': lane, '--group-scale': scale, animationDelay: delay + 's', animationDuration: duration + 's' } as CSSProperties}>
          {members.map((outfit, index) => <Walker key={outfit} outfit={outfit} lantern={Boolean(lantern && index === 0)} />)}
        </div>
      ))}
    </div>
  )
}
