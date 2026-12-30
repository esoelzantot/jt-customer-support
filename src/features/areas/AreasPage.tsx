import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { linkAreas } from '../branches/areas.ts'
import { useBranches } from '../branches/branchStore.ts'
import { arabicName, governorateOf, splitCode } from '../branches/names.ts'
import { BranchView } from './BranchView.tsx'
import { BranchWall, type Tile } from './BranchWall.tsx'
import { answer, createPlaceIndex } from './placeSearch.ts'

/** Most branches a search shows at once. */
const MANY = 12
const read = (url: string) => {
  const p = new URLSearchParams(url)
  return { query: p.get('q') ?? '', code: p.get('b') }
}

/** Every branch on the same card. A search leaves the branches that answer; a card opens into the branch's own view. */
export function AreasPage() {
  const { t } = useTranslation()
  const { info: published, areas, loading } = useBranches()
  const { info, groups } = useMemo(() => linkAreas(published, areas), [published, areas])
  const find = useMemo(() => createPlaceIndex(groups), [groups])

  const [params, setParams] = useSearchParams()
  const url = params.toString()
  // The URL updates a beat after typing, so the field keeps its own copy.
  const [view, setView] = useState(() => read(url))
  /** The last branch opened: its card and its page morph into each other. */
  const [active, setActive] = useState<string | null>(view.code)
  /** Addresses we asked for that may still be on their way, oldest first. */
  const written = useRef<string[]>([url])
  useEffect(() => {
    const at = written.current.lastIndexOf(url)
    if (at !== -1) {
      written.current = written.current.slice(at)
      return
    }
    written.current = [url]
    setView(read(url))
  }, [url])
  const { query, code } = view

  const go = (q: string, b: string | null, replace: boolean) => {
    const next = new URLSearchParams()
    if (q) next.set('q', q)
    if (b) next.set('b', b)
    written.current.push(next.toString())
    setView({ query: q, code: b })
    setParams(next, { replace, preventScrollReset: true })
  }
  /** Opening and closing a branch: the card grows into the panel where the browser can do that. */
  const morph = (change: () => void) => {
    const run = () => {
      flushSync(change)
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
    if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) run()
    else document.startViewTransition(run).ready.catch(() => {}) // Skipped, e.g. because the window was resized.
  }
  const open = (b: string) => {
    flushSync(() => setActive(b))
    // A step of its own in the history, so the browser's back button returns to the wall.
    morph(() => go(query, b, false))
  }

  const branch = info.find((b) => b.code === code)
  const searching = query.trim().length > 1
  const result = useMemo(() => answer(info, groups, find, query), [info, groups, find, query])
  const counts = useMemo(() => {
    const all = new Map<string, { areas: number; cities: number }>()
    for (const g of groups) {
      if (searching && result.governorate && g.governorate !== result.governorate) continue
      const { areas, cities } = all.get(g.branch) ?? { areas: 0, cities: 0 }
      all.set(g.branch, { areas: areas + g.areas.length, cities: cities + 1 })
    }
    return all
  }, [groups, searching, result])
  /** By governorate, then by name. */
  const all = useMemo(() => {
    const key = (b: (typeof info)[number]) => `${governorateOf(b.code)} ${arabicName(b.code)}`
    return info.filter((b) => splitCode(b.code).zone).sort((a, b) => key(a).localeCompare(key(b), 'ar'))
  }, [info])
  const none = { areas: 0, cities: 0 }
  const tiles: Tile[] = searching
    ? result.found.slice(0, result.governorate ? undefined : MANY).map((found) => ({ branch: found.branch, ...(counts.get(found.branch.code) ?? none), found }))
    : all.map((b) => ({ branch: b, ...(counts.get(b.code) ?? none) }))

  if (branch && areas) {
    const places = searching ? (result.found.find((f) => f.branch === branch)?.places ?? []) : []
    return (
      <div className="mx-auto max-w-7xl px-4 pt-4 pb-16 sm:px-6">
        <BranchView key={branch.code} branch={branch} groups={groups.filter((g) => g.branch === branch.code)} places={places} onBack={() => morph(() => go(query, null, false))} />
      </div>
    )
  }

  const exact = result.found.filter((f) => f.match === 'exact').length
  const note = !areas
    ? t(loading ? 'areas.loading' : 'areas.notPublished')
    : !searching
      ? t('areas.hint')
      : result.governorate
        ? t('areas.governorate', { name: result.governorate })
        : !tiles.length
          ? t('areas.none')
          : result.found[0].match === 'guess'
            ? t('areas.guess', { q: query })
            : result.found.length > MANY
              ? t('areas.cut', { n: MANY })
              : exact > 1
                ? t('areas.several')
                : t('areas.servedBy')

  return (
    <div className="mx-auto max-w-7xl px-4 pt-4 pb-16 sm:px-6">
      <div className="grid grid-cols-1 items-center gap-x-10 gap-y-4 sm:grid-cols-[auto_minmax(0,1fr)]">
        <h1 className="text-4xl font-bold sm:text-5xl">{t('areas.heading')}</h1>
        <label className="group flex items-center gap-3 rounded-full border border-line bg-white px-5 text-ink-500 shadow-card transition-colors focus-within:border-brand-200 hover:border-brand-200">
          <span className="sr-only">{t('areas.searchLabel')}</span>
          <svg viewBox="0 0 24 24" className="size-5 shrink-0 group-focus-within:text-brand-600" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            disabled={!areas}
            value={query}
            onChange={(e) => go(e.target.value, null, true)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') go('', null, true)
              if (e.key === 'Enter' && searching && tiles.length) open(tiles[0].branch.code)
            }}
            placeholder={t('areas.placeholder')}
            className="h-14 min-w-0 flex-1 bg-transparent text-lg text-ink outline-none placeholder:text-ink-500 [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button type="button" onClick={() => go('', null, true)} className="-me-2 min-h-9 shrink-0 rounded-md border border-line bg-cream px-2.5 text-sm font-semibold hover:text-ink">
              {t('areas.clear')}
            </button>
          )}
        </label>
      </div>
      <p role="status" className="mt-4 mb-4 text-lg text-ink-700">{note}</p>
      {areas && <BranchWall tiles={tiles} governorate={searching ? result.governorate : null} active={active} onOpen={open} />}
    </div>
  )
}
