import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { Link, useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import rabbitUrl from '@/assets/brand/mascot-rabbit.png'
import { MapPinIcon } from '@/components/icons/GuideIcons'
import { Spinner } from '@/components/ui/Spinner'
import { BranchBrowser } from './BranchBrowser.tsx'
import { useCoverage } from './coverageStore.ts'
import { Verdict } from './Verdict.tsx'

const EXAMPLES = ['توشكي', 'سيوة', 'العاصمة الإدارية', 'عيون موسى', 'اطسا', 'المعادي']

/** Cycles placeholder examples so the field hints at what to type. */
function useRotatingPlaceholder(items: string[], ms = 2600) {
  const [i, setI] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setI((n) => (n + 1) % items.length), ms)
    return () => window.clearInterval(id)
  }, [items.length, ms])
  return items[i]
}

/** The value once typing pauses, so a half-typed name is never declared "served". */
function useSettled(value: string, ms: number) {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const id = window.setTimeout(() => setSettled(value), ms)
    return () => window.clearTimeout(id)
  }, [value, ms])
  return settled
}

export function CoveragePage() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const settled = useSettled(query, 220)
  const coverage = useCoverage()
  const index = coverage.status === 'ready' ? coverage.index : null
  const inputRef = useRef<HTMLInputElement>(null)
  const resultRef = useRef<HTMLDivElement>(null)
  const example = useRotatingPlaceholder(EXAMPLES)

  const setQuery = (q: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (q) next.set('q', q)
        else next.delete('q')
        return next
      },
      { replace: true, preventScrollReset: true },
    )

  const pick = (name: string) => {
    setQuery(name)
    inputRef.current?.focus()
    window.setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
  }

  const result = useMemo(() => index?.search(settled) ?? null, [index, settled])
  const limitedCount = useMemo(() => index?.areas.filter((a) => a.mode === 'limited').length ?? 0, [index])

  return (
    <>
      {/* Header */}
      <div className="mx-auto max-w-7xl px-4 pt-4 sm:px-6">
        <motion.header
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="relative overflow-hidden rounded-[2.25rem] bg-brand-600 text-white shadow-brand"
        >
          <div aria-hidden className="bg-speed-lines absolute inset-0" />
          <div className="relative px-6 py-9 sm:px-10 sm:py-12 md:pe-56">
            <nav aria-label="breadcrumb" className="flex items-center gap-2 text-sm text-white/75">
              <Link to="/" className="hover:text-white hover:underline">{t('nav.home')}</Link>
              <span aria-hidden>/</span>
              <span className="text-white">{t('coverage.title')}</span>
            </nav>
            <h1 className="mt-2 flex items-center gap-3 text-3xl font-bold sm:text-4xl lg:text-5xl">
              <MapPinIcon className="size-10 shrink-0 sm:size-12" />
              {t('coverage.title')}
            </h1>
            <p className="mt-3 max-w-2xl leading-7 text-white/85">{t('coverage.description')}</p>

            {/* Search */}
            <label className="group relative mt-7 block max-w-2xl">
              <span className="sr-only">{t('coverage.searchLabel')}</span>
              <svg viewBox="0 0 24 24" className="pointer-events-none absolute inset-y-0 start-5 my-auto size-6 text-ink-300 group-focus-within:text-brand-600" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                ref={inputRef}
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Escape' && setQuery('')}
                placeholder={t('coverage.placeholder', { example })}
                className="w-full rounded-[1.5rem] bg-white py-4.5 ps-14 pe-14 text-lg text-ink shadow-lift outline-none ring-4 ring-white/20 transition placeholder:text-ink-300 focus:ring-white/50"
              />
              {query && (
                <button type="button" onClick={() => setQuery('')} aria-label={t('tickets.clear')} className="absolute inset-y-0 end-4 my-auto grid size-8 place-items-center rounded-full text-xl text-ink-500 hover:bg-cream">
                  ×
                </button>
              )}
            </label>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-white/75">{t('coverage.try')}</span>
              {EXAMPLES.map((e) => (
                <button key={e} type="button" onClick={() => pick(e)} className="rounded-full bg-white/15 px-3 py-1 font-semibold ring-1 ring-white/20 transition hover:bg-white hover:text-brand-700">
                  {e}
                </button>
              ))}
            </div>
          </div>
          <motion.img
            src={rabbitUrl}
            alt=""
            aria-hidden
            draggable={false}
            initial={{ y: '75%', rotate: 10 }}
            animate={{ y: '30%', rotate: 0 }}
            transition={{ type: 'spring', stiffness: 90, damping: 12, delay: 0.35 }}
            whileHover={{ y: '12%', rotate: -5 }}
            className="absolute bottom-0 end-10 hidden w-40 drop-shadow-2xl md:block lg:end-14 lg:w-44"
          />
        </motion.header>
      </div>

      <div className="mx-auto max-w-7xl space-y-10 px-4 pt-8 pb-24 sm:px-6">
        {/* Stats */}
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { n: index?.areas.length ?? '…', label: t('coverage.stats.areas') },
            { n: index?.branches.length ?? '…', label: t('coverage.stats.branches') },
            { n: index ? limitedCount : '…', label: t('coverage.stats.limited') },
            { n: coverage.status === 'ready' ? coverage.label.replace(/\./g, '-') : '…', label: t('coverage.stats.version') },
          ].map((s) => (
            <li key={s.label} className="rounded-2xl bg-white p-4 ring-1 ring-line">
              <p className="text-display truncate text-2xl text-brand-600 rtl:text-right" dir="ltr" title={String(s.n)}>{s.n}</p>
              <p className="mt-0.5 text-sm text-ink-500">{s.label}</p>
            </li>
          ))}
        </ul>

        {/* Verdict */}
        <section ref={resultRef} aria-live="polite" className="scroll-mt-28">
          {coverage.status === 'ready' && coverage.unconfirmed && (
            <p role="status" className="mb-4 rounded-2xl bg-amber-100 px-4 py-3 font-semibold text-amber-950">
              {t('coverage.unconfirmed')}
            </p>
          )}
          {result ? <Verdict result={result} onPick={pick} /> : <Spinner />}
        </section>

        {/* Browse */}
        <section aria-labelledby="browse-title">
          <h2 id="browse-title" className="text-2xl font-bold">{t('coverage.browseTitle')}</h2>
          <p className="mt-1 mb-5 text-ink-500">{t('coverage.browseHint')}</p>
          {index && <BranchBrowser areas={index.areas} onPick={pick} />}
        </section>
      </div>
    </>
  )
}
