import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'
import { GUIDE_SECTIONS } from '@/features/guides/sections'
import { isLatin, matches } from '@/features/guides/search'
import type { LocalizedText } from '@/features/guides/types'
import { useGuideCollection } from '@/features/guides/useGuideCollection'
import { useLocalized } from '@/features/guides/useLocalized'
import { AreasIcon, CalculatorIcon, MapPinIcon, StoreIcon } from '@/components/icons/GuideIcons'
import type { AreaInfo, CoverageIndex } from '@/features/coverage/areaSearch.ts'
import { branchName } from '@/features/coverage/branches.ts'
import { arabicName, governorateOf } from '@/features/branches/names.ts'
import type { BranchHit } from '@/features/branches/search.ts'
import { checkItem } from '@/features/new-order/prohibited'
import { Highlight } from '@/features/tickets/Highlight'

type Props = { open: boolean; initialQuery: string; onClose: () => void }

type Result = {
  id: string
  group: 'prohibited' | 'branches' | 'coverage' | 'sections' | 'tickets' | 'financial' | 'newOrder'
  title: string
  meta?: string
  icon: string | React.ReactNode
  to: string
}

const both = (t?: LocalizedText) => (t ? `${t.ar} ${t.en ?? ''}` : '')

/** Same counting as groupByPlace(), without loading the search engine up front. */
const distinctPlaces = (list: AreaInfo[]) => new Set(list.map((a) => [a.area, a.branch, a.mode, a.days.join()].join('|'))).size

export default function CommandPalette({ open, initialQuery, onClose }: Props) {
  return <AnimatePresence>{open && <Palette key="palette" initialQuery={initialQuery} onClose={onClose} />}</AnimatePresence>
}

function Palette({ initialQuery, onClose }: Omit<Props, 'open'>) {
  const { t } = useTranslation()
  const l = useLocalized()
  const navigate = useNavigate()
  const listId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const [query, setQuery] = useState(initialQuery)
  const [active, setActive] = useState(0)
  const { status, data } = useGuideCollection('ticketCategories')
  const { data: inquiries } = useGuideCollection('financialInquiries')
  const { data: orderSteps } = useGuideCollection('newOrderProcedures')

  // The remote-areas list and its search engine load only once someone actually types.
  const [wantsCoverage, setWantsCoverage] = useState(initialQuery.trim().length > 1)
  const [coverage, setCoverage] = useState<CoverageIndex | null>(null)
  const [findBranches, setFindBranches] = useState<((q: string) => BranchHit[]) | null>(null)
  useEffect(() => {
    if (!wantsCoverage) return
    let alive = true
    let stop: (() => void) | undefined
    void import('@/features/coverage/coverageStore.ts').then((m) => {
      if (alive) stop = m.watchCoverage((s) => setCoverage(s.status === 'ready' ? s.index : null))
    })
    void Promise.all([import('@/features/branches/search.ts'), import('@/features/branches/shipped.ts')]).then(([{ searchBranches }, { SHIPPED_BRANCHES }]) => {
      if (alive) setFindBranches(() => (q: string) => searchBranches(SHIPPED_BRANCHES, q))
    })
    return () => {
      alive = false
      stop?.()
    }
  }, [wantsCoverage])

  const results = useMemo<Result[]>(() => {
    const sections: Result[] = GUIDE_SECTIONS.filter((s) => matches(`${t(`sections.${s.key}.title`)} ${t(`sections.${s.key}.short`)}`, query)).map((s) => ({
      id: `section-${s.slug}`,
      group: 'sections',
      title: t(`sections.${s.key}.title`),
      meta: t(`sections.${s.key}.short`),
      icon: <s.Icon className="size-5" />,
      to: `/guides/${s.slug}`,
    }))
    if (matches(`${t('coverage.title')} ${t('coverage.searchKeywords')}`, query)) {
      sections.push({ id: 'section-coverage', group: 'sections', title: t('coverage.title'), meta: t('coverage.short'), icon: <MapPinIcon className="size-5" />, to: '/coverage' })
    }
    if (matches(`${t('branches.title')} ${t('branches.searchKeywords')}`, query)) {
      sections.push({ id: 'section-branches', group: 'sections', title: t('branches.title'), meta: t('branches.short'), icon: <StoreIcon className="size-5" />, to: '/branches' })
    }
    if (matches(`${t('areas.title')} ${t('areas.searchKeywords')}`, query)) {
      sections.push({ id: 'section-areas', group: 'sections', title: t('areas.title'), meta: t('areas.short'), icon: <AreasIcon className="size-5" />, to: '/areas' })
    }
    if (matches(`${t('rates.title')} ${t('rates.searchKeywords')}`, query)) {
      sections.push({ id: 'section-rates', group: 'sections', title: t('rates.title'), meta: t('rates.short'), icon: <CalculatorIcon className="size-5" />, to: '/rates' })
    }
    const tickets: Result[] = data.flatMap((c) =>
      c.subtypes
        .filter((s) => matches(`${both(s.title)} ${both(s.subtitle)} ${both(s.whenToUse)} ${both(s.note)} ${both(c.title)}`, query))
        .map((s) => ({
          id: `ticket-${s.id}`,
          group: 'tickets' as const,
          title: l(s.title),
          meta: l(c.title),
          icon: c.icon ?? '🎫',
          to: `/guides/tickets#${s.id}`,
        })),
    )
    const financial: Result[] = inquiries
      .filter((q) => matches([q.title, q.group, q.details, ...q.employeeActions, ...(q.replies ?? []).map((r) => r.text)].map(both).join(' '), query))
      .map((q) => ({
        id: `financial-${q.id}`,
        group: 'financial' as const,
        title: l(q.title),
        meta: l(q.details),
        icon: q.icon ?? '💬',
        to: `/guides/financial#${q.id}`,
      }))
    const steps: Result[] = orderSteps
      .filter((s) => matches([s.title, s.summary, ...s.steps, ...s.requirements].map(both).join(' '), query))
      .map((s) => ({
        id: `step-${s.id}`,
        group: 'newOrder' as const,
        title: l(s.title),
        meta: l(s.summary),
        icon: s.icon ?? '📦',
        to: `/guides/new-order#${s.id}`,
      }))

    // "Can I ship X?" — answer straight from the prohibited-items list.
    const verdict = query.trim().length >= 2 ? checkItem(query) : null
    const prohibited: Result[] =
      verdict?.kind === 'prohibited'
        ? verdict.hits.slice(0, 3).map(({ category, item }) => ({
            id: `prohibited-${item.name}`,
            group: 'prohibited' as const,
            title: `⛔ ${item.name}`,
            meta: `${t('search.prohibitedMeta')} · ${category.title}`,
            icon: category.icon,
            to: `/guides/new-order?check=${encodeURIComponent(query.trim())}#shipment-type`,
          }))
        : []

    // "Is this area served?" — only exact area hits, so a word inside another cell doesn't look like a verdict.
    const found = coverage?.search(query)
    const areaHits: Result[] = found
      ? found.matches
          .filter((m) => m.kind === 'exact')
          .slice(0, 3)
          .map((m) => ({
            id: `area-${m.info.row}`,
            group: 'coverage' as const,
            title: `${m.info.mode === 'limited' ? '🕒' : '⛔'} ${m.info.area}`,
            meta: `${m.info.mode === 'limited' ? t('coverage.badgeLimited') : t('coverage.badgeNoDelivery')} · ${branchName(m.info.branch)}`,
            icon: <MapPinIcon className="size-5" />,
            to: `/coverage?q=${encodeURIComponent(m.info.area)}`,
          }))
      : []
    // Otherwise one line leading to every area that contains the text.
    if (found?.verdict === 'partial' && query.trim().length >= 3) {
      areaHits.push({
        id: 'areas-containing',
        group: 'coverage',
        title: t('coverage.list.containing', { q: query.trim(), count: distinctPlaces(found.containing.map((c) => c.info)) }),
        meta: t('coverage.title'),
        icon: <MapPinIcon className="size-5" />,
        to: `/coverage?q=${encodeURIComponent(query.trim())}`,
      })
    }

    const branches: Result[] = (query.trim().length > 1 ? (findBranches?.(query) ?? []) : [])
      .filter((h) => h.by === 'name')
      .slice(0, 3)
      .map(({ branch }) => ({
        id: `branch-${branch.code}`,
        group: 'branches' as const,
        title: arabicName(branch.code),
        meta: branch.address || (governorateOf(branch.code) ?? undefined),
        icon: <StoreIcon className="size-5" />,
        to: `/branches?b=${encodeURIComponent(branch.code)}`,
      }))

    return [...prohibited, ...branches, ...areaHits, ...sections, ...tickets.slice(0, query ? 40 : 6), ...financial.slice(0, query ? 20 : 4), ...steps.slice(0, query ? 20 : 3)]
  }, [data, inquiries, orderSteps, coverage, findBranches, query, t, l])

  const safeActive = Math.min(active, Math.max(results.length - 1, 0))

  useEffect(() => {
    inputRef.current?.focus()
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${safeActive}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [safeActive])

  const go = (r?: Result) => {
    if (!r) return
    onClose()
    navigate(r.to)
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((i) => Math.min(i + 1, results.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      go(results[safeActive])
    } else if (e.key === 'Escape') {
      onClose()
    }
  }

  let lastGroup: Result['group'] | null = null

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[12vh]">
      <motion.div
        aria-hidden
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-ink/50 backdrop-blur-sm"
      />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={t('search.title')}
        initial={{ opacity: 0, y: -16, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -10, scale: 0.98 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-2xl overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 ring-ink/5"
      >
        <div className="flex items-center gap-3 border-b border-line px-5">
          <svg viewBox="0 0 24 24" className="size-5 shrink-0 text-brand-600" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            ref={inputRef}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={results[safeActive] ? `${listId}-${safeActive}` : undefined}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              if (e.target.value.trim().length > 1) setWantsCoverage(true)
              setActive(0)
            }}
            onKeyDown={onKeyDown}
            placeholder={t('search.placeholder')}
            className="h-16 min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-ink-300"
          />
          <kbd className="rounded-lg border border-line px-2 py-1 text-xs font-semibold text-ink-500">Esc</kbd>
        </div>

        <ul ref={listRef} id={listId} role="listbox" className="max-h-[min(60vh,28rem)] overflow-y-auto p-2">
          {status === 'loading' && results.length <= GUIDE_SECTIONS.length && (
            <li className="px-4 py-3 text-sm text-ink-500">{t('search.loading')}</li>
          )}
          {results.length === 0 && status !== 'loading' && <li className="px-4 py-10 text-center text-ink-500">{t('search.empty')}</li>}
          {results.map((r, i) => {
            const header = r.group !== lastGroup
            lastGroup = r.group
            const latin = isLatin(r.title)
            return (
              <li key={r.id} role="presentation">
                {header && <p className="px-3 pt-3 pb-1.5 text-xs font-semibold text-ink-500">{t(`search.groups.${r.group}`)}</p>}
                <div
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === safeActive}
                  data-index={i}
                  onMouseMove={() => setActive(i)}
                  onClick={() => go(r)}
                  className={clsx(
                    'relative flex cursor-pointer items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors',
                    i === safeActive ? 'bg-brand-50' : 'hover:bg-cream',
                  )}
                >
                  {i === safeActive && <motion.span layoutId="palette-active" className="absolute inset-y-2 start-0 w-1 rounded-full bg-brand-600" />}
                  <span className={clsx('grid size-10 shrink-0 place-items-center rounded-xl text-lg', i === safeActive ? 'bg-white text-brand-600 shadow-card' : 'bg-cream text-ink-500')}>
                    {r.icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={clsx('block truncate font-semibold', latin && 'rtl:text-right')} dir={latin ? 'ltr' : undefined}>
                      <Highlight text={r.title} query={query} />
                    </span>
                    {r.meta && (
                      <span className={clsx('block truncate text-sm text-ink-500', isLatin(r.meta) && 'rtl:text-right')} dir={isLatin(r.meta) ? 'ltr' : undefined}>
                        {r.meta}
                      </span>
                    )}
                  </span>
                  <svg viewBox="0 0 24 24" className={clsx('size-4 shrink-0 transition rtl:-scale-x-100', i === safeActive ? 'text-brand-600' : 'text-transparent')} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                </div>
              </li>
            )
          })}
        </ul>

        <footer className="flex items-center gap-4 border-t border-line bg-cream/60 px-5 py-2.5 text-xs text-ink-500">
          <span><kbd className="font-semibold">↑↓</kbd> {t('search.hintNavigate')}</span>
          <span><kbd className="font-semibold">Enter</kbd> {t('search.hintOpen')}</span>
        </footer>
      </motion.div>
    </div>
  )
}
