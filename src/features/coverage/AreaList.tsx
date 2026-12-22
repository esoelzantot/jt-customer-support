import { useId, useMemo, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'
import { AreaCard } from './AreaCard.tsx'
import { groupByPlace, type AreaInfo } from './areaSearch.ts'
import { branchName } from './branches.ts'
import type { Range } from './contains.ts'

export type ListedArea = { info: AreaInfo; ranges?: Range[] }

const PAGE = 12

/** The name with the typed letters marked. */
function Highlighted({ text, ranges = [] }: { text: string; ranges?: Range[] }) {
  const out: ReactNode[] = []
  let from = 0
  for (const [a, b] of ranges) {
    if (a < from) continue
    out.push(text.slice(from, a), <mark key={a} className="rounded bg-amber-200 text-inherit">{text.slice(a, b)}</mark>)
    from = b
  }
  return <>{out}{text.slice(from)}</>
}

/** Matching areas as a list: narrow by branch, open one in place to see its full card. */
export function AreaList({ title, hint, areas }: { title: (count: number) => string; hint?: string; areas: ListedArea[] }) {
  const { t } = useTranslation()
  const id = useId()
  const [branch, setBranch] = useState<string | null>(null)
  const [visible, setVisible] = useState(PAGE)
  const [open, setOpen] = useState<number | null>(null)

  const places = useMemo(() => {
    const ranges = new Map(areas.map((a) => [a.info.row, a.ranges]))
    return groupByPlace(areas.map((a) => a.info)).map((lines) => ({ lines, info: lines[0], ranges: ranges.get(lines[0].row) }))
  }, [areas])
  const branches = useMemo(() => {
    const counts = new Map<string, number>()
    for (const p of places) counts.set(p.info.branch, (counts.get(p.info.branch) ?? 0) + 1)
    return [...counts].sort((a, b) => b[1] - a[1])
  }, [places])
  const shown = branch ? places.filter((p) => p.info.branch === branch) : places

  const choose = (b: string | null) => {
    setBranch(b)
    setVisible(PAGE)
    setOpen(null)
  }
  const chip = (on: boolean) =>
    clsx('shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 transition', on ? 'bg-ink text-white ring-ink' : 'bg-cream text-ink-700 ring-line hover:bg-white hover:ring-brand-600')

  return (
    <section aria-labelledby={id} className="rounded-[2rem] bg-white p-4 shadow-card ring-1 ring-line sm:p-6">
      <h2 id={id} className="px-1 text-xl font-bold sm:text-2xl">{title(places.length)}</h2>
      {hint && <p className="mt-1 px-1 leading-7 text-ink-500">{hint}</p>}

      {branches.length > 1 && places.length > 6 && (
        <div role="group" aria-label={t('coverage.list.filter')} className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-wrap sm:px-0 sm:pb-0">
          <button type="button" aria-pressed={!branch} onClick={() => choose(null)} className={chip(!branch)}>{t('coverage.list.all')} · {places.length}</button>
          {branches.map(([b, n]) => (
            <button key={b} type="button" aria-pressed={branch === b} onClick={() => choose(b)} className={chip(branch === b)}>{branchName(b)} · {n}</button>
          ))}
        </div>
      )}

      <ul className="mt-4 divide-y divide-line">
        {shown.slice(0, visible).map(({ lines, info, ranges }) => {
          const isOpen = open === info.row
          const limited = info.mode === 'limited'
          const points = [...new Set(lines.flatMap((l) => l.pickupPoint ?? []))]
          return (
            <li key={info.row}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : info.row)}
                className={clsx('flex w-full items-center gap-3 rounded-2xl px-3 py-3.5 text-start transition hover:bg-cream', isOpen && 'bg-cream')}
              >
                <span aria-hidden className={clsx('size-3 shrink-0 rounded-full', limited ? 'bg-amber-500' : 'bg-brand-600')} />
                <span className="min-w-0 flex-1">
                  <span className="block text-lg font-bold leading-snug"><Highlighted text={info.area} ranges={ranges} /></span>
                  <span className="mt-0.5 block text-sm leading-6 text-ink-500">
                    {branchName(info.branch)}
                    {points.length > 0 && <> · {t('coverage.list.pickup', { point: points.join(t('coverage.or')) })}</>}
                  </span>
                </span>
                <span className={clsx('hidden shrink-0 rounded-full px-3 py-1 text-xs font-bold sm:block', limited ? 'bg-amber-100 text-amber-900' : 'bg-brand-50 text-brand-700')}>
                  {limited ? t('coverage.badgeLimited') : t('coverage.list.notServed')}
                </span>
                <svg viewBox="0 0 24 24" className={clsx('size-5 shrink-0 text-ink-500 transition-transform', isOpen && 'rotate-180')} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }} className="overflow-hidden">
                    <div className="p-2 pb-5 sm:p-3 sm:pb-6"><AreaCard lines={lines} /></div>
                  </motion.div>
                )}
              </AnimatePresence>
            </li>
          )
        })}
      </ul>

      {shown.length > visible && (
        <button type="button" onClick={() => setVisible((n) => n + PAGE * 2)} className="mt-3 w-full rounded-2xl bg-cream py-3 font-bold transition hover:bg-ink hover:text-white">
          {t('coverage.list.more', { count: shown.length - visible })}
        </button>
      )}
    </section>
  )
}
