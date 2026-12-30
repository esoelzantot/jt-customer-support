import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'
import { arabicName, governorateOf } from '../branches/names.ts'
import type { BranchInfo } from '../branches/types.ts'
import { fitName, mosaic } from './mosaic.ts'
import { whereOf, type Found, type PlaceHit } from './placeSearch.ts'

export type Tile = { branch: BranchInfo; count: number; found?: Found }

/** More areas, deeper red. */
const TONES: [from: number, style: string][] = [
  [200, 'bg-brand-950 text-white'],
  [115, 'bg-brand-800 text-white'],
  [55, 'bg-brand-600 text-white'],
  [28, 'bg-brand-300 text-brand-950'],
  [8, 'bg-brand-100 text-brand-950'],
  [1, 'bg-white text-ink'],
  [0, 'border-2 border-dashed border-ink-300 text-ink-500'],
]
const toneOf = ({ count, found }: Tile, governorate: boolean) => {
  if (!found || governorate) return TONES.find(([from]) => count >= from)![1]
  return { exact: 'bg-brand-600 text-white', part: 'bg-brand-100 text-brand-950', guess: 'bg-brand-100 text-brand-950', name: 'bg-white text-ink' }[found.match]
}

type Props = { tiles: Tile[]; governorate: string | null; /** The tile that opens into (or came back from) the branch view. */ active: string | null; onOpen: (code: string) => void }

/** Every branch on one screen. Searching keeps only the branches that answer, and they grow to fill it. */
export function BranchWall({ tiles, governorate, active, onOpen }: Props) {
  const { t } = useTranslation()
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setSize({ width: e.contentRect.width, height: e.contentRect.height }))
    watch.observe(box.current!)
    return () => watch.disconnect()
  }, [])

  const searching = tiles.some((x) => x.found) && !governorate
  const exact = tiles.filter((x) => x.found?.match === 'exact').length
  const weightOf = (x: Tile) => (!searching ? 1.4 + x.count / 45 : x.found?.match === 'exact' ? Math.max(3, ((tiles.length - exact) * 2) / exact) : 1)
  const ordered = [...tiles].sort((a, b) => weightOf(b) - weightOf(a))
  const total = ordered.reduce((n, x) => n + weightOf(x), 0)
  const small = size.width < 640
  // A phone scrolls through the wall; a desktop sees it whole.
  const height = small ? (searching ? Math.min(560, 190 * Math.sqrt(tiles.length) + 130 * Math.max(0, tiles.length - 4)) : Math.max(320, (total * 5200) / (size.width || 1))) : size.height
  const boxes = mosaic(ordered.map(weightOf), size.width, height, small ? 6 : 8)

  /** A city shared between branches: name some of its areas, so the agent can tell which one it is. */
  const sample = ({ kind, group }: PlaceHit) => {
    const shared = kind === 'city' && tiles.some((x) => x.found?.places.some((o) => o.kind === 'city' && o.group !== group && o.group.city === group.city && o.group.governorate === group.governorate))
    if (!shared) return null
    return group.areas.length ? t('areas.including', { list: group.areas.slice(0, 3).join('، ') }) : t('areas.unnamed')
  }

  return (
    <div ref={box} className="relative sm:min-h-[34rem] sm:flex-1" style={small && size.width ? { height } : undefined}>
      <ul>
        {boxes.map((b, i) => {
          const tile = ordered[i]
          const { branch, found, count } = tile
          const name = arabicName(branch.code)
          const huge = b.width > 520 && b.height > 340
          const pad = huge ? 36 : b.width > 210 ? 20 : b.width > 120 ? 14 : 9
          const places = found?.places ?? []
          const shown = places.slice(0, b.height > 260 ? 3 : 1)
          const named = searching && found?.match === 'name'
          const label = searching ? Math.min(b.height * 0.42, 150) : 0
          const font = fitName(name, b.width - pad * 2, (b.height - pad * 2 - label) * (searching ? 1 : 0.62), huge ? 160 : searching ? 88 : 54)
          const roomy = b.width > 150 && b.height > 120
          return (
            <li key={branch.code} className="absolute start-auto left-0 top-0 transition-[transform,width,height] duration-500 ease-out-expo starting:opacity-0" style={{ width: b.width, height: b.height, transform: `translate(${b.x}px, ${b.y}px)` }}>
              <button
                type="button"
                onClick={() => onOpen(branch.code)}
                style={{ padding: pad, borderRadius: Math.min(28, Math.max(12, b.height / 7)), viewTransitionName: active === branch.code ? 'branch' : undefined }}
                className={clsx('flex size-full flex-col items-start justify-between overflow-hidden text-start transition-[background-color,box-shadow] duration-300 hover:shadow-[inset_0_0_0_3px_var(--color-ink)] focus-visible:shadow-[inset_0_0_0_3px_var(--color-ink)]', toneOf(tile, governorate !== null))}
              >
                {searching && (
                  <span className={clsx('block w-full', huge ? 'text-3xl leading-snug' : b.width > 260 ? 'text-lg' : 'text-sm')}>
                    {named && t('areas.sameName')}
                    {shown.map((p, k) => (
                      <span key={k} className="line-clamp-3">
                        <span className="font-bold">{p.name}</span> {whereOf(p)}
                        {roomy && sample(p) && <span className="block opacity-80">{sample(p)}</span>}
                      </span>
                    ))}
                    {places.length > shown.length && <span className="block opacity-80">{t('areas.andMore', { n: places.length - shown.length })}</span>}
                  </span>
                )}
                <span className="max-w-full font-bold" style={{ fontSize: font, lineHeight: 1.25 }}>
                  {name}
                  {roomy && b.height > 150 && !searching && !governorate && governorateOf(branch.code) !== name && <span className="mt-1 block text-sm font-normal opacity-80">{governorateOf(branch.code)}</span>}
                </span>
                {!searching && b.height > 58 && (
                  <span className="tabular-nums opacity-90" style={{ fontSize: Math.max(12, Math.min(34, font * 0.62)), lineHeight: 1.2 }}>
                    {count}
                    <span className="sr-only"> {t('areas.title')}</span>
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
