import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'
import { BranchDetail } from './BranchDetail.tsx'
import { BranchList } from './BranchList.tsx'
import { BranchMap } from './BranchMap.tsx'
import { arabicName } from './names.ts'
import { useBranches } from './branchStore.ts'
import { linkAreas } from './areas.ts'
import { PlaceList } from './PlaceList.tsx'
import { answer, createPlaceIndex, type PlaceHit } from './placeSearch.ts'
import { useCairoNow } from './useCairoNow.ts'

const glide = { duration: 0.6, ease: [0.22, 1, 0.36, 1] as const }

/** Longest list shown before asking for a fuller name. */
const MANY = 20
const FEW = 6

export function BranchesPage() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const url = params.toString()
  // The URL updates a beat after typing, so the field keeps its own copy: fast typing would lose letters otherwise.
  const [view, setView] = useState<{ query: string; code: string | null; place?: PlaceHit }>({ query: params.get('q') ?? '', code: params.get('b') })
  const { query, code, place } = view
  /** Addresses we asked for that may still be on their way, oldest first. */
  const written = useRef<string[]>([url])
  useEffect(() => {
    // Someone else changed the address: Ctrl+K, a link, or the back button.
    const at = written.current.lastIndexOf(url)
    if (at !== -1) {
      written.current = written.current.slice(at)
      return
    }
    written.current = [url]
    const next = new URLSearchParams(url)
    setView({ query: next.get('q') ?? '', code: next.get('b') })
  }, [url])
  const { info: published, staff, areas, loading } = useBranches()
  const { info, groups } = useMemo(() => linkAreas(published, areas), [published, areas])
  const findPlaces = useMemo(() => createPlaceIndex(groups), [groups])
  const now = useCairoNow()
  const [hovered, setHovered] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const update = (q: string, b: string | null, from?: PlaceHit) => {
    const next = new URLSearchParams()
    if (q) next.set('q', q)
    if (b) next.set('b', b)
    setHovered(null)
    setView({ query: q, code: b, place: from })
    written.current.push(next.toString())
    setParams(next, { replace: true, preventScrollReset: true })
  }
  const pick = (picked: string, from?: PlaceHit) => {
    update(query, picked, from)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const found = useMemo(() => answer(info, findPlaces, query), [info, findPlaces, query])
  const branch = info.find((b) => b.code === code) ?? found.branch
  const searching = query.trim() !== ''
  const idle = !searching && !branch

  /** The searched places inside the open branch: the one that was picked, else what the name matched. */
  const inBranch = place ? [place] : found.places.filter((p) => p.group.branch === branch?.code && p.match === 'exact')
  const ledHere = inBranch.length || found.places.length > 3 ? inBranch : found.places.filter((p) => p.group.branch === branch?.code)
  const places = found.places.filter((p) => !ledHere.includes(p))
  const shownPlaces = places.slice(0, branch ? FEW : MANY)
  const guessing = places[0]?.match === 'guess'

  const { governorate } = found
  const serving = useMemo(() => {
    const cities = new Map<string, string[]>()
    for (const g of groups) if (g.governorate === governorate) cities.set(g.branch, [...(cities.get(g.branch) ?? []), g.city])
    return cities
  }, [groups, governorate])
  const inGovernorate = info.filter((b) => serving.has(b.code) && b !== branch)
  /** Already on screen as "المعادي … فرع المعادي". */
  const listed = new Set(shownPlaces.filter((p) => p.match === 'exact').map((p) => p.group.branch))
  const named = found.named.filter((h) => h.branch !== branch && !listed.has(h.branch.code) && !serving.has(h.branch.code) && !(governorate && h.by !== 'name')).map((h) => h.branch)
  const count = places.length + inGovernorate.length + named.length + (branch ? 1 : 0)
  const lit = useMemo(
    () => (searching ? new Set([...found.places.map((p) => p.group.branch), ...serving.keys(), ...found.named.map((h) => h.branch.code)]) : null),
    [searching, found, serving],
  )

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-x-12 gap-y-6 px-4 pt-4 pb-16 sm:px-6 lg:min-h-[calc(100dvh-4rem)] lg:grid-cols-2">
      {/* Idle, the question and the search sit mid-page; once there is something to show they glide to the top. */}
      <section className={clsx('flex min-w-0 flex-col lg:pt-8', idle && 'lg:justify-center lg:pb-24')}>
        <motion.h1 layout="position" transition={glide} className={idle ? 'mb-6 text-5xl leading-tight font-bold sm:text-7xl sm:leading-tight' : 'sr-only'}>
          {t('branches.ask')}
        </motion.h1>
        {/* Same look as the search field in the site's top bar. */}
        <motion.label layout="position" transition={glide} className="group flex items-center gap-3 rounded-full border border-line bg-white px-5 text-ink-500 shadow-card transition-colors focus-within:border-brand-200 hover:border-brand-200">
          <span className="sr-only">{t(areas ? 'branches.searchAllLabel' : 'branches.searchLabel')}</span>
          <svg viewBox="0 0 24 24" className="size-5 shrink-0 group-focus-within:text-brand-600 group-hover:text-brand-600" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            ref={inputRef}
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            value={query}
            onChange={(e) => update(e.target.value, null)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') update('', null)
              if (e.key !== 'Enter' || branch) return
                // Enter opens the first line of the list, whichever kind it is.
                if (places.length) pick(places[0].group.branch, places[0])
                else if (inGovernorate.length || named.length) pick((inGovernorate[0] ?? named[0]).code)
            }}
            placeholder={t(areas ? 'branches.placeholderAll' : 'branches.placeholder')}
            className="h-14 min-w-0 flex-1 bg-transparent text-lg text-ink outline-none placeholder:text-ink-500 [&::-webkit-search-cancel-button]:hidden"
          />
          {!idle && (
            <button
              type="button"
              onClick={() => {
                update('', null)
                inputRef.current?.focus()
              }}
              className="-me-2 min-h-9 shrink-0 rounded-md border border-line bg-cream px-2.5 text-sm font-semibold hover:text-ink"
            >
              {t('branches.clear')}
            </button>
          )}
        </motion.label>

        {!idle && (
          <div className="pt-6">
            {branch && (
              <BranchDetail
                key={branch.code + ledHere.map((p) => p.name + p.group.city).join()}
                branch={branch}
                people={staff?.[branch.code] ?? []}
                staffReady={staff !== null}
                loading={loading}
                now={now}
                groups={areas && groups.filter((g) => g.branch === branch.code)}
                places={ledHere}
                onGovernorate={(name) => update(name, null)}
              />
            )}
            {searching && <p role="status" className={count ? 'sr-only' : 'text-xl'}>{t(count ? 'branches.found' : areas ? 'branches.noneAll' : 'branches.none', { count, q: query })}</p>}
            <div className={clsx('space-y-10', branch && 'mt-10')}>
              {shownPlaces.length > 0 && (
                <section>
                  {(branch || guessing) && <h2 className="mb-1 text-ink-500">{guessing ? t('branches.guess', { q: query }) : t('branches.others')}</h2>}
                  <PlaceList list={shownPlaces} hovered={hovered} onHover={setHovered} onPick={(p) => pick(p.group.branch, p)} />
                  {places.length > shownPlaces.length && <p className="pt-3 text-ink-500">{t('branches.more', { count: places.length - shownPlaces.length })}</p>}
                </section>
              )}
              {inGovernorate.length > 0 && (
                <section>
                  <h2 className={branch ? 'mb-1 text-ink-500' : 'mb-2 text-3xl font-bold'}>{t('branches.governorate', { name: governorate })}</h2>
                  <BranchList list={inGovernorate} hovered={hovered} onHover={setHovered} onPick={pick} note={(c) => (serving.get(c) ?? []).filter((city) => city !== arabicName(c)).join('، ')} />
                </section>
              )}
              {named.length > 0 && (
                <section>
                  {(branch || shownPlaces.length > 0) && <h2 className="mb-1 text-ink-500">{t(shownPlaces.length > 0 ? 'branches.named' : 'branches.others')}</h2>}
                  <BranchList list={named} hovered={hovered} onHover={setHovered} onPick={pick} />
                </section>
              )}
            </div>
          </div>
        )}
      </section>

      <div className="relative h-56 max-lg:order-first sm:h-80 lg:sticky lg:top-20 lg:h-[calc(100dvh-6rem)]">
        <BranchMap list={info} found={lit} active={branch} hovered={hovered} onHover={setHovered} onPick={pick} />
      </div>
    </div>
  )
}
