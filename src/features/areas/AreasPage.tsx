import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { motion } from 'motion/react'
import clsx from 'clsx'
import { linkAreas } from '../branches/areas.ts'
import { useBranches } from '../branches/branchStore.ts'
import { arabicName } from '../branches/names.ts'
import type { AreaGroup } from '../branches/types.ts'
import { AreaField, type Focus } from './AreaField.tsx'
import { answer, createPlaceIndex, whereOf, type PlaceHit } from './placeSearch.ts'

const MANY = 7
const fits = (s: string) => (s.length > 26 ? 'text-2xl sm:text-3xl' : s.length > 14 ? 'text-3xl sm:text-4xl' : 'text-4xl sm:text-5xl xl:text-6xl')

/** One sentence to complete: "العميل في … يبقى فرع …". Beside it, every area in the country. */
export function AreasPage() {
  const { t } = useTranslation()
  const { info: published, areas, loading } = useBranches()
  const { info, groups } = useMemo(() => linkAreas(published, areas), [published, areas])
  const find = useMemo(() => createPlaceIndex(groups), [groups])
  const inputRef = useRef<HTMLInputElement>(null)
  const [city, setCity] = useState<AreaGroup | null>(null)

  const [params, setParams] = useSearchParams()
  const url = params.toString()
  // The URL updates a beat after typing, so the field keeps its own copy.
  const read = (p: URLSearchParams) => ({ query: p.get('q') ?? '', code: p.get('b') })
  const [view, setView] = useState(() => read(params))
  const written = useRef<string[]>([url])
  useEffect(() => {
    const at = written.current.lastIndexOf(url)
    if (at !== -1) {
      written.current = written.current.slice(at)
      return
    }
    written.current = [url]
    setView(read(new URLSearchParams(url)))
  }, [url])
  const { query, code } = view
  const go = useCallback(
    (q: string, b: string | null = null) => {
      const next = new URLSearchParams()
      if (q) next.set('q', q)
      if (b) next.set('b', b)
      setCity(null)
      setView({ query: q, code: b })
      written.current.push(next.toString())
      setParams(next, { replace: true, preventScrollReset: true })
    },
    [setParams],
  )
  /** Picked from a list or the field, which may be far below the sentence. */
  const show = useCallback(
    (q: string, b: string | null = null) => {
      go(q, b)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    },
    [go],
  )
  const openGovernorate = useCallback((name: string) => show(t('areas.governorate', { name })), [show, t])
  const openArea = useCallback((group: AreaGroup, area: string | null) => show(area && area !== group.city ? `${area}، ${group.city}` : group.city, group.branch), [show])
  /** Where a branch was opened from, to look at the right part of it. */
  const [from, setFrom] = useState<string | null>(null)
  const openBranch = useCallback(
    (b: string, governorate: string | null) => {
      setFrom(governorate)
      show('', b)
    },
    [show],
  )
  const clear = useCallback(() => go(''), [go])

  const serving = useCallback((g: string) => new Set(groups.filter((x) => x.governorate === g).map((x) => x.branch)), [groups])
  const found = useMemo(() => answer(info, find, query, code, serving), [info, find, query, code, serving])
  const branch = found.kind === 'branch' ? found.branch : null
  const focus = useMemo<Focus>(() => {
    const hits = found.kind === 'branch' || found.kind === 'choice' ? found.places : []
    return {
      governorate: found.kind === 'governorate' ? found.name : from,
      branch: found.kind === 'branch' ? found.branch.code : null,
      places: hits.map((h) => ({ group: h.group, area: h.kind === 'city' ? null : h.name })),
    }
  }, [found, from])

  const own = useMemo(() => {
    if (!branch) return []
    const here = (g: AreaGroup) => Number(focus.places.some((p) => p.group === g)) * 2 + Number(g.governorate === focus.governorate)
    return groups.filter((g) => g.branch === branch.code).sort((a, b) => here(b) - here(a))
  }, [branch, groups, focus])
  const inside = found.kind === 'governorate' ? info.filter((b) => serving(found.name).has(b.code)) : []
  const total = own.reduce((n, g) => n + g.areas.length, 0)
  const place = found.kind === 'branch' ? found.places[0] : undefined
  const loose = !query && branch !== null
  const ready = areas !== null

  /** A city shared between branches: name some of its areas, so the agent can tell which one it is. */
  const sample = (h: PlaceHit) => {
    if (h.kind !== 'city' || found.kind !== 'choice') return null
    if (!found.places.some((o) => o.kind === 'city' && o.group !== h.group && o.group.city === h.group.city && o.group.governorate === h.group.governorate)) return null
    return h.group.areas.length ? t('areas.including', { list: h.group.areas.slice(0, 3).join('، ') }) : t('areas.unnamed')
  }

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-x-10 px-4 pb-16 sm:px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <section className="min-w-0 pt-8 lg:pt-16">
        <h1 className="sr-only">{t('areas.title')}</h1>
        <label htmlFor="area" className="block text-4xl leading-snug font-bold sm:text-5xl sm:leading-snug xl:text-6xl xl:leading-snug">{t('areas.customerIn')}</label>
        <div className="flex items-end gap-3 border-b-4 border-ink transition-colors focus-within:border-brand-600">
          <input
            id="area"
            ref={inputRef}
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            disabled={!ready}
            value={query}
            onChange={(e) => go(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') clear()
              if (e.key === 'Enter' && found.kind === 'choice') openArea(found.places[0].group, found.places[0].kind === 'city' ? null : found.places[0].name)
            }}
            placeholder={t(loose ? 'areas.anyOfThese' : 'areas.placeholder')}
            className={clsx('h-16 min-w-0 flex-1 bg-transparent font-bold text-brand-600 outline-none placeholder:text-ink-300 sm:h-24 [&::-webkit-search-cancel-button]:hidden', fits(query || t(loose ? 'areas.anyOfThese' : 'areas.placeholder')))}
          />
          {(query || branch) && (
            <button
              type="button"
              onClick={() => {
                clear()
                inputRef.current?.focus()
              }}
              className="mb-3 min-h-9 shrink-0 rounded-full bg-white px-4 text-sm font-bold hover:bg-line"
            >
              {t('areas.clear')}
            </button>
          )}
        </div>

        <div role="status" className="mt-5 text-4xl leading-snug font-bold sm:text-5xl sm:leading-snug xl:text-6xl xl:leading-snug">
          {found.kind === 'governorate' ? (
            <span className="text-3xl sm:text-5xl">{t('areas.thenOneOf', { count: inside.length })}</span>
          ) : (
            <>
              {t('areas.then')}{' '}
              {branch ? (
                <motion.span key={branch.code} initial={{ opacity: 0, y: '0.35em' }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }} className="inline-block text-brand-600">
                  {arabicName(branch.code)}
                </motion.span>
              ) : (
                <span aria-hidden className="inline-block w-32 border-b-4 border-dotted border-ink-300 align-baseline sm:w-48" />
              )}
            </>
          )}
        </div>

        {!ready && <p className="mt-8 max-w-[44ch] text-lg text-ink-700">{t(loading ? 'areas.loading' : 'areas.notPublished')}</p>}
        {ready && found.kind === 'empty' && <p className="mt-8 max-w-[40ch] text-lg text-ink-500">{t('areas.hint')}</p>}
        {ready && found.kind === 'none' && <p className="mt-8 max-w-[44ch] text-lg text-ink-700">{t('areas.none')}</p>}

        {found.kind === 'choice' && (
          <div className="mt-8">
            <h2 className="mb-1 text-lg text-ink-500">{found.guess ? t('areas.guess', { q: query }) : t('areas.whichOne')}</h2>
            <ul>
              {found.places.slice(0, MANY).map((h, i) => (
                <li key={i} className="border-b border-line last:border-0">
                  <button type="button" onClick={() => openArea(h.group, h.kind === 'city' ? null : h.name)} className="flex min-h-14 w-full items-center justify-between gap-4 py-2.5 text-start hover:text-brand-700">
                    <span className="min-w-0">
                      <span className="text-lg font-bold">{h.name}</span> <span className="text-ink-500">{whereOf(h)}</span>
                      {sample(h) && <span className="block text-sm text-ink-500">{sample(h)}</span>}
                    </span>
                    <span className="max-w-[45%] shrink-0 text-end font-bold">{arabicName(h.group.branch)}</span>
                  </button>
                </li>
              ))}
            </ul>
            {found.places.length > MANY && <p className="pt-3 text-ink-500">{t('areas.more', { count: found.places.length - MANY })}</p>}
          </div>
        )}

        {found.kind === 'governorate' && (
          <ul className="mt-8">
            {inside.map((b) => {
              const mine = groups.filter((g) => g.branch === b.code && g.governorate === found.name)
              return (
                <li key={b.code} className="border-b border-line last:border-0">
                  <button type="button" onClick={() => openBranch(b.code, found.name)} className="flex min-h-14 w-full items-baseline justify-between gap-4 py-2.5 text-start hover:text-brand-700">
                    <span className="shrink-0 text-lg font-bold">{arabicName(b.code)}</span>
                    <span className="line-clamp-2 text-end text-ink-500">{mine.map((g) => g.city).join('، ')}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}

        {branch && ready && (
          <div className="mt-6">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-lg">
              {place && <p className="text-ink-700">{[place.name, whereOf(place)].join('، ')}</p>}
              <Link to={`/branches?b=${encodeURIComponent(branch.code)}`} className="font-bold underline decoration-brand-300 decoration-2 underline-offset-8 hover:text-brand-700">{t('areas.details')}</Link>
            </div>
            {!own.length && <p className="mt-6 text-lg text-ink-700">{t('areas.noAreas')}</p>}
            <div className="mt-8" key={branch.code + (place?.name ?? '')}>
              {total > 0 && <p className="mb-1 text-ink-500">{t('areas.count', { count: total })}</p>}
              {own.map((g) => (
                <div key={g.governorate + g.city} className="border-b border-line last:border-0" onMouseEnter={() => setCity(g)} onMouseLeave={() => setCity(null)}>
                  {!g.areas.length ? (
                    <p className="flex min-h-12 items-center text-lg font-bold">{g.city}</p>
                  ) : (
                    <details className="group" open={own.length === 1 || place?.group === g}>
                      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 text-lg font-bold hover:text-brand-700 [&::-webkit-details-marker]:hidden">
                        {g.city}
                        <span className="text-base font-normal text-ink-500 tabular-nums">{g.areas.length}</span>
                      </summary>
                      <ul className="columns-2 gap-x-6 pb-4">
                        {g.areas.map((a, i) => (
                          <li key={i} className="break-inside-avoid">
                            <button type="button" onClick={() => openArea(g, a)} aria-current={place?.group === g && place.name === a ? 'true' : undefined} className="min-h-8 text-start break-words text-ink-700 hover:text-brand-700 aria-[current]:font-bold aria-[current]:text-brand-700">
                              {a}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      <div className="relative -mx-4 h-[30rem] max-lg:mt-8 sm:mx-0 lg:sticky lg:top-28 lg:h-[calc(100dvh-7rem)] xl:top-16 xl:h-[calc(100dvh-4rem)]">
        {ready && <AreaField groups={groups} focus={focus} city={city} onGovernorate={openGovernorate} onBranch={openBranch} onArea={openArea} onClear={clear} />}
      </div>
    </div>
  )
}
