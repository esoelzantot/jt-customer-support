import { useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { BranchDetail } from './BranchDetail.tsx'
import { BranchList } from './BranchList.tsx'
import { BranchMap } from './BranchMap.tsx'
import { useBranches } from './branchStore.ts'
import { arabicName } from './names.ts'
import { clearWinner, searchBranches } from './search.ts'
import type { BranchInfo } from './types.ts'
import { useCairoNow } from './useCairoNow.ts'

const isUnit = (b: BranchInfo) => b.region === 'project' || b.region === 'hub'

export function BranchesPage() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const { info, staff, loading } = useBranches()
  const now = useCairoNow()
  const [hovered, setHovered] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  const update = (q: string, b: string | null) => {
    const next = new URLSearchParams()
    if (q) next.set('q', q)
    if (b) next.set('b', b)
    setHovered(null)
    setParams(next, { replace: true, preventScrollReset: true })
    panelRef.current?.scrollTo({ top: 0 })
  }

  const all = useMemo(() => [...info].sort((a, b) => Number(isUnit(a)) - Number(isUnit(b)) || arabicName(a.code).localeCompare(arabicName(b.code), 'ar')), [info])
  const hits = useMemo(() => searchBranches(info, query), [info, query])
  const branch = info.find((b) => b.code === params.get('b')) ?? clearWinner(hits)
  const searching = query.trim() !== ''
  const found = useMemo(() => (searching ? new Set(hits.map((h) => h.branch.code)) : null), [searching, hits])
  const others = hits.map((h) => h.branch).filter((b) => b !== branch)
  const pick = (code: string) => update(query, code)
  const listProps = { now, hovered, onHover: setHovered, onPick: pick }

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-4 px-4 pt-2 pb-6 sm:px-6 lg:h-[max(40rem,calc(100dvh-4rem))] lg:grid-cols-2">
      <section aria-label={t('branches.title')} className="flex min-h-0 min-w-0 flex-col rounded-[2rem] bg-white max-lg:order-2">
        <div className="px-5 pt-6 sm:px-9 sm:pt-8">
          <h1 className="font-bold text-brand-700">{t('branches.title')}</h1>
          <label className="mt-3 flex items-center gap-3 rounded-full bg-cream ps-5 pe-2 ring-brand-600 transition-shadow focus-within:ring-2">
            <span className="sr-only">{t('branches.searchLabel')}</span>
            <svg viewBox="0 0 24 24" className="size-6 shrink-0 text-ink-500" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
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
              className="h-16 min-w-0 flex-1 bg-transparent text-xl font-semibold outline-none placeholder:font-normal placeholder:text-ink-500 [&::-webkit-search-cancel-button]:hidden"
            />
            {(query || branch) && (
              <button
                type="button"
                onClick={() => {
                  update('', null)
                  inputRef.current?.focus()
                }}
                className="min-h-12 shrink-0 rounded-full px-4 font-semibold text-ink-700 hover:bg-white"
              >
                {t('branches.showAll')}
              </button>
            )}
          </label>
        </div>

        <div ref={panelRef} className="min-h-0 flex-1 overflow-y-auto px-5 pt-6 pb-8 sm:px-9">
          {branch && <BranchDetail key={branch.code} branch={branch} people={staff?.[branch.code] ?? []} staffReady={staff !== null} loading={loading} now={now} />}
          {!searching && !branch && <BranchList list={all} {...listProps} />}
          {searching && (
            <>
              <p role="status" className={branch ? 'sr-only' : 'mb-2 text-ink-500'}>{t(hits.length ? 'branches.results' : 'branches.none', { count: hits.length, q: query })}</p>
              {others.length > 0 && (
                <>
                  {branch && <h2 className="mt-10 mb-1 text-ink-500">{t('branches.others')}</h2>}
                  <BranchList list={others} {...listProps} />
                </>
              )}
            </>
          )}
        </div>
      </section>

      <div className="relative h-56 overflow-hidden rounded-[2rem] bg-brand-600 sm:h-96 lg:h-auto">
        <BranchMap list={info} found={found} active={branch} hovered={hovered} onHover={setHovered} onPick={pick} />
      </div>
    </div>
  )
}
