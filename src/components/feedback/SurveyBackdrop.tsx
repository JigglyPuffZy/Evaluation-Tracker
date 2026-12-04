import type { CSSProperties } from 'react'
import { CsfFace } from './CsfFace'

const STARS = Array.from({ length: 34 }, (_, i) => ({
  left: (i * 37 + 11) % 100,
  top: (i * 53 + 7) % 100,
  size: 1 + (i % 3),
  delay: (i % 7) * 0.6,
}))

const FACES = [
  { face: 5, left: 6, top: 22, size: 50, style: 'solid', delay: 0, dur: 7 },
  { face: 4, left: 94, top: 30, size: 56, style: 'blue', delay: -2, dur: 8.5 },
  { face: 3, left: 4, top: 70, size: 40, style: 'glass', delay: -4, dur: 6.5 },
  { face: 5, left: 96, top: 78, size: 46, style: 'solid', delay: -3, dur: 7.5 },
  { face: 4, left: 90, top: 8, size: 36, style: 'glass', delay: -1, dur: 6 },
  { face: 5, left: 9, top: 46, size: 34, style: 'glass', delay: -5, dur: 8 },
] as const

/** Animated navy background shared with the landing page. Decorative only. */
export function SurveyBackdrop() {
  return (
    <div className="sv-backdrop" aria-hidden="true">
      <span className="sv-glow sv-glow-a" />
      <span className="sv-glow sv-glow-b" />
      <span className="sv-grid" />
      {STARS.map((star, index) => (
        <span
          key={index}
          className="sv-star"
          style={{
            left: `${star.left}%`,
            top: `${star.top}%`,
            width: star.size,
            height: star.size,
            animationDelay: `${star.delay}s`,
          }}
        />
      ))}
      {FACES.map((item, index) => (
        <span
          key={`face-${index}`}
          className={`sv-face is-${item.style}`}
          style={
            {
              left: `${item.left}%`,
              top: `${item.top}%`,
              '--s': `${item.size}px`,
              '--delay': `${item.delay}s`,
              '--dur': `${item.dur}s`,
              '--i': index,
            } as CSSProperties
          }
        >
          <span className="sv-face-in">
            <CsfFace value={item.face} size={Math.round(item.size * 0.62)} />
          </span>
        </span>
      ))}
    </div>
  )
}
