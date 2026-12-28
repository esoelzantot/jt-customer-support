import { useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'
import { BranchShelves, Sticker } from './BranchShelves.tsx'
import { useBranches } from './branchStore.ts'
import { isOpenAt } from './hours.ts'
import { governorateOf } from './names.ts'
import { clearWinner, searchBranches } from './search.ts'
import { useCairoNow } from './useCairoNow.ts'
import { Waybill } from './Waybill.tsx'

const REGIONS = ['all', 'cairo', 'east', 'south'] as const

export function BranchesPage() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const picked = params.get('b')
  const { info, staff, loading } = useBranches()
  const now = useCairoNow()
  const [region, setRegion] = useState<(typeof REGIONS)[number]>('all')
  const [openOnly, setOpenOnly] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const printerRef = useRef<HTMLDivElement>(null)

  const update = (q: string, b: string | null) => {
    const next = new URLSearchParams()
    if (q) next.set('q', q)
    if (b) next.set('b', b)
    setParams(next, { replace: true, preventScrollReset: true })
  }
  const pick = (code: string) => {
    update(query, code)
    printerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const hits = useMemo(() => searchBranches(info, query), [info, query])
  const branch = info.find((b) => b.code === picked) ?? clearWinner(hits)
  const others = hits.filter((h) => h.branch.code !== branch?.code)
  const shelf = info.filter((b) => (region === 'all' || b.region === region) && (!openOnly || (b.hours && isOpenAt(b.hours, now))))
  const total = info.filter((b) => b.region !== 'project' && b.region !== 'hub').length

  return (
    <div className="mx-auto max-w-7xl px-4 pt-4 pb-24 sm:px-6">
      {/* The printer: type a name, the branch's label comes out of the slot */}
      <header className="relative rounded-t-[2.25rem] rounded-b-xl bg-brand-600 text-white">
        <div aria-hidden className="bg-speed-lines absolute inset-0 rounded-[inherit]" />
        <div className="relative px-6 pt-9 pb-10 sm:px-10 sm:pt-11">
          <nav aria-label="breadcrumb" className="flex items-center gap-2 text-sm text-white/85">
            <Link to="/" className="hover:text-white hover:underline">{t('nav.home')}</Link>
            <span aria-hidden>/</span>
            <span className="text-white">{t('branches.title')}</span>
          </nav>
          <h1 className="mt-2 text-3xl font-bold sm:text-4xl">{t('branches.title')}</h1>
          <label className="group relative mt-6 block">
            <span className="sr-only">{t('branches.searchLabel')}</span>
            <input
              ref={inputRef}
              autoFocus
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
              className="w-full border-0 border-b-4 border-white/40 bg-transparent py-3 pe-14 text-3xl font-bold text-white outline-none transition-colors placeholder:font-normal placeholder:text-white/70 focus:border-white sm:text-5xl [&::-webkit-search-cancel-button]:hidden"
            />
            {(query || picked) && (
              <button
                type="button"
                onClick={() => {
                  update('', null)
                  inputRef.current?.focus()
                }}
                aria-label={t('tickets.clear')}
                className="absolute inset-y-0 end-0 my-auto grid size-11 place-items-center rounded-full text-3xl hover:bg-white/15"
              >
                ×
              </button>
            )}
          </label>
          <p className="mt-4 text-white/90">{t('branches.hint', { n: total })}</p>
        </div>
      </header>

      <div ref={printerRef} className="scroll-mt-28 lg:scroll-mt-20">
        <div aria-hidden className="relative z-10 mx-3 -mt-2 h-4 rounded-full bg-ink shadow-[inset_0_-3px_0_rgb(255_255_255/0.12)] sm:mx-6" />
        <div className="relative -mt-2 px-5 sm:px-10">
          {branch ? (
            <Waybill key={branch.code} branch={branch} people={staff?.[branch.code] ?? []} staffReady={staff !== null} loading={loading} now={now} />
          ) : (
            <p role="status" className="bg-white px-6 pt-9 pb-7 text-lg shadow-card">
              {!query ? t('branches.empty') : hits.length ? t('branches.several', { count: hits.length, q: query }) : t('branches.none', { q: query })}
            </p>
          )}
        </div>
      </div>

      {query && others.length > 0 && (
        <section aria-labelledby="matches-title" className={branch ? 'mt-2' : 'mt-8'}>
          <h2 id="matches-title" className="text-xl font-bold">{t(branch ? 'branches.others' : 'branches.choose')}</h2>
          <div className="mt-4 flex flex-wrap gap-2">
            {others.map((h) => (
              <Sticker key={h.branch.code} branch={h.branch} active={false} now={now} note={h.by === 'address' ? t('branches.inAddress') : h.by === 'name' ? (governorateOf(h.branch.code) ?? undefined) : undefined} onPick={pick} />
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="all-title" className="mt-14">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <h2 id="all-title" className="text-2xl font-bold">{t('branches.all')}</h2>
          <div className="flex flex-wrap items-center gap-2">
            {REGIONS.map((r) => (
              <button key={r} type="button" aria-pressed={region === r} onClick={() => setRegion(r)} className={clsx('min-h-10 rounded-md px-3.5 font-semibold transition-colors', region === r ? 'bg-ink text-white' : 'text-ink-700 hover:bg-white')}>
                {t(`branches.regions.${r}`)}
              </button>
            ))}
            <label className="ms-2 flex min-h-10 cursor-pointer items-center gap-2 font-semibold">
              <input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} className="size-5 accent-brand-600" />
              {t('branches.openOnly')}
            </label>
          </div>
        </div>
        {shelf.length ? <BranchShelves list={shelf} active={branch?.code ?? null} now={now} onPick={pick} /> : <p className="border-t-2 border-ink py-6">{t('branches.noneOpen')}</p>}
      </section>
    </div>
  )
}
