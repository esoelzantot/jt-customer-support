import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'
import { BranchDetail } from './BranchDetail.tsx'
import { BranchList } from './BranchList.tsx'
import { BranchMap } from './BranchMap.tsx'
import { useBranches } from './branchStore.ts'
import { clearWinner, searchBranches } from './search.ts'
import { useCairoNow } from './useCairoNow.ts'

const glide = { duration: 0.6, ease: [0.22, 1, 0.36, 1] as const }

export function BranchesPage() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const url = params.toString()
  // The URL updates a beat after typing, so the field keeps its own copy: fast typing would lose letters otherwise.
  const [view, setView] = useState({ query: params.get('q') ?? '', code: params.get('b') })
  const { query, code } = view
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
  const { info, staff, loading } = useBranches()
  const now = useCairoNow()
  const [hovered, setHovered] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const update = (q: string, b: string | null) => {
    const next = new URLSearchParams()
    if (q) next.set('q', q)
    if (b) next.set('b', b)
    setHovered(null)
    setView({ query: q, code: b })
    written.current.push(next.toString())
    setParams(next, { replace: true, preventScrollReset: true })
  }
  const pick = (picked: string) => update(query, picked)

  const hits = useMemo(() => searchBranches(info, query), [info, query])
  const branch = info.find((b) => b.code === code) ?? clearWinner(hits)
  const searching = query.trim() !== ''
  const found = useMemo(() => (searching ? new Set(hits.map((h) => h.branch.code)) : null), [searching, hits])
  const others = hits.map((h) => h.branch).filter((b) => b !== branch)
  const idle = !searching && !branch

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-x-12 gap-y-6 px-4 pt-4 pb-16 sm:px-6 lg:min-h-[calc(100dvh-4rem)] lg:grid-cols-2">
      {/* Idle, the question and the search sit mid-page; once there is something to show they glide to the top. */}
      <section className={clsx('flex min-w-0 flex-col lg:pt-8', idle && 'lg:justify-center lg:pb-24')}>
        <motion.h1 layout="position" transition={glide} className={idle ? 'mb-6 text-5xl leading-tight font-bold sm:text-7xl sm:leading-tight' : 'sr-only'}>
          {t('branches.ask')}
        </motion.h1>
        {/* Same look as the search field in the site's top bar. */}
        <motion.label layout="position" transition={glide} className="group flex items-center gap-3 rounded-full border border-line bg-white px-5 text-ink-500 shadow-card transition-colors focus-within:border-brand-200 hover:border-brand-200">
          <span className="sr-only">{t('branches.searchLabel')}</span>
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
              if (e.key === 'Enter' && hits.length) pick(branch?.code ?? hits[0].branch.code)
            }}
            placeholder={t('branches.placeholder')}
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
            {branch && <BranchDetail key={branch.code} branch={branch} people={staff?.[branch.code] ?? []} staffReady={staff !== null} loading={loading} now={now} />}
            {searching && <p role="status" className={hits.length ? 'sr-only' : 'text-xl'}>{t(hits.length ? 'branches.results' : 'branches.none', { count: hits.length, q: query })}</p>}
            {others.length > 0 && (
              <div className={clsx(branch && 'mt-12')}>
                {branch && <h2 className="mb-1 text-ink-500">{t('branches.others')}</h2>}
                <BranchList list={others} hovered={hovered} onHover={setHovered} onPick={pick} />
              </div>
            )}
          </div>
        )}
      </section>

      <div className="relative h-56 max-lg:order-first sm:h-80 lg:sticky lg:top-20 lg:h-[calc(100dvh-6rem)]">
        <BranchMap list={info} found={found} active={branch} hovered={hovered} onHover={setHovered} onPick={pick} />
      </div>
    </div>
  )
}
