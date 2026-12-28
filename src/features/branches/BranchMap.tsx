import { useMemo } from 'react'
import clsx from 'clsx'
import { LAND, MAP, NILE, placeOf, viewAround, viewOf, WHOLE, type Point } from './geo.ts'
import { arabicName } from './names.ts'
import type { BranchInfo } from './types.ts'

type Props = {
  list: BranchInfo[]
  /** Branches the search found; null = not searching. */
  found: Set<string> | null
  active: BranchInfo | null
  hovered: string | null
  onHover: (code: string | null) => void
  onPick: (code: string) => void
}

/** Egypt drawn in dots, one red dot per branch. It flies to whatever is searched or picked. The list beside it does the same job for keyboards and screen readers. */
export function BranchMap({ list, found, active, hovered, onHover, onPick }: Props) {
  const spots = useMemo(() => list.flatMap((b) => { const p = placeOf(b.code); return p ? [{ code: b.code, p }] : [] }), [list])
  const at = active && placeOf(active.code)
  const view = at ? viewOf(at, spots.map((s) => s.p)) : found?.size ? viewAround(spots.filter((s) => found.has(s.code)).map((s) => s.p)) : WHOLE
  const onScreen = (p: Point) => ({ left: `${50 + ((p.x - view.x) * view.scale * 100) / MAP.width}%`, top: `${50 + ((p.y - view.y) * view.scale * 100) / MAP.height}%` })
  /** Land and river thicken a little up close, so a zoomed view doesn't look empty. */
  const grow = Math.min(2, Math.sqrt(view.scale))
  const label = spots.find((s) => s.code === (hovered ?? active?.code))

  return (
    <div aria-hidden className={clsx('absolute inset-0 grid place-items-center overflow-hidden [container-type:size]', view !== WHOLE && '[mask-image:radial-gradient(closest-side,black_82%,transparent)]')}>
      <div className="relative" style={{ aspectRatio: `${MAP.width} / ${MAP.height}`, width: `min(100cqw, ${(100 * MAP.width) / MAP.height}cqh)` }}>
        <svg viewBox={`0 0 ${MAP.width} ${MAP.height}`} className="absolute inset-0 size-full overflow-visible" fill="none" strokeLinecap="round">
          <g
            className="transition-transform duration-1000 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ transform: `translate(${MAP.width / 2}px, ${MAP.height / 2}px) scale(${view.scale}) translate(${-view.x}px, ${-view.y}px)` }}
          >
            <path d={LAND} className="stroke-ink-300" strokeWidth={2.6 * grow} vectorEffect="non-scaling-stroke" />
            <path d={NILE} className="stroke-ink-300" strokeWidth={2 * grow} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            {spots.map(({ code, p }) => {
              const lit = code === active?.code || code === hovered
              const dim = active ? !lit : found !== null && !found.has(code)
              const d = `M${p.x} ${p.y}h0`
              return (
                <g key={code} className="cursor-pointer text-brand-600" onMouseEnter={() => onHover(code)} onMouseLeave={() => onHover(null)} onClick={() => onPick(code)}>
                  <path d={d} stroke="currentColor" strokeWidth={lit ? 34 : 18} strokeOpacity={lit ? 0.18 : 0} pointerEvents="stroke" vectorEffect="non-scaling-stroke" className="transition-[stroke-width] duration-300" />
                  <path d={d} stroke="currentColor" strokeWidth={lit ? 15 : 9} strokeOpacity={dim ? 0.25 : 1} pointerEvents="none" vectorEffect="non-scaling-stroke" className="transition-[stroke-width] duration-300" />
                </g>
              )
            })}
          </g>
        </svg>
        {label && (
          <span
            key={label.code}
            style={onScreen(label.p)}
            className={clsx('pointer-events-none absolute -translate-x-1/2 translate-y-6 whitespace-nowrap rounded-full bg-ink px-4 py-1.5 font-bold text-white', label.code === active?.code && 'animate-[label-in_300ms_600ms_both]')}
          >
            {arabicName(label.code)}
          </span>
        )}
      </div>
    </div>
  )
}
