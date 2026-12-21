import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'
import type { AreaInfo, CoverageIndex } from '../areaSearch.ts'
import { branchName } from '../branches.ts'
import { normalize, stem } from '../text.ts'

type Props = { index: CoverageIndex; onEdit: (a: AreaInfo) => void; onDelete: (a: AreaInfo) => void }
type Show = 'all' | 'no-delivery' | 'limited' | 'manual'
const PAGE = 40

const words = (s: string) => normalize(s).split(' ').filter(Boolean).map(stem)

/** The whole list with a plain filter: every typed word must appear somewhere in the row. */
export function AreaTable({ index, onEdit, onDelete }: Props) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [branch, setBranch] = useState('')
  const [show, setShow] = useState<Show>('all')
  const [limit, setLimit] = useState(PAGE)

  const haystacks = useMemo(() => new Map(index.areas.map((a) => [a.row, words(`${a.area} ${a.pickup} ${branchName(a.branch)} ${a.branch} ${a.row}`).join(' ')])), [index])
  const shown = useMemo(() => {
    const q = words(query)
    const list = index.areas.filter(
      (a) => (!branch || a.branch === branch) && (show === 'all' || (show === 'manual' ? Boolean(a.manual) : a.mode === show)) && q.every((w) => haystacks.get(a.row)?.includes(w)),
    )
    // Newest manual rows are at the end of the list; that's the first thing to check in this view.
    return show === 'manual' ? list.reverse() : list
  }, [index, haystacks, query, branch, show])
  const branches = useMemo(() => [...index.branches].sort((a, b) => branchName(a).localeCompare(branchName(b), 'ar')), [index])

  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v)
    setLimit(PAGE)
  }

  return (
    <div>
      <div className="flex flex-wrap gap-3">
        <input type="search" value={query} onChange={(e) => reset(setQuery)(e.target.value)} placeholder={t('admin.coverage.filter')} aria-label={t('admin.coverage.filter')} className="field min-w-56 flex-1" />
        <select value={branch} onChange={(e) => reset(setBranch)(e.target.value)} aria-label={t('admin.coverage.columns.branch')} className="field w-auto max-w-full">
          <option value="">{t('admin.coverage.allBranches')}</option>
          {branches.map((b) => <option key={b} value={b}>{branchName(b)}</option>)}
        </select>
        <select value={show} onChange={(e) => reset(setShow)(e.target.value as Show)} aria-label={t('admin.coverage.columns.status')} className="field w-auto max-w-full">
          {(['all', 'no-delivery', 'limited', 'manual'] as const).map((s) => <option key={s} value={s}>{t(`admin.coverage.show.${s}`)}</option>)}
        </select>
      </div>

      <p className="mt-3 text-sm text-ink-500" aria-live="polite">{t('admin.coverage.count', { n: shown.length, total: index.areas.length })}</p>

      {shown.length === 0 ? (
        <p className="mt-3 rounded-3xl border-2 border-dashed border-line p-10 text-center text-ink-500">{t('admin.coverage.none')}</p>
      ) : (
        <ul className="mt-3 divide-y divide-line overflow-hidden rounded-3xl bg-white ring-1 ring-line">
          {shown.slice(0, limit).map((a) => (
            <li key={a.row} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4 hover:bg-cream/60">
              <div className="min-w-48 flex-1">
                <p className="font-extrabold leading-snug">
                  {a.area}
                  {a.manual && <span className="ms-2 rounded-full bg-cream px-2 py-0.5 text-xs font-semibold text-ink-700 ring-1 ring-line">{t(`admin.coverage.manualTag.${a.manual}`)}</span>}
                </p>
                <p className="mt-0.5 text-sm text-ink-500">{branchName(a.branch)}</p>
              </div>
              <div className="min-w-48 flex-1 text-sm">
                <p className={clsx('font-semibold', a.mode === 'limited' ? 'text-amber-800' : 'text-brand-700')}>{t(`admin.coverage.show.${a.mode}`)}</p>
                <p className="leading-snug text-ink-700">{a.pickup || t('coverage.noPoint')}</p>
              </div>
              <div className="flex gap-1">
                <button type="button" onClick={() => onEdit(a)} aria-label={`${t('admin.edit')} ${a.area}`} className="rounded-full px-3 py-1.5 text-sm font-bold text-brand-700 hover:bg-brand-50">{t('admin.edit')}</button>
                <button type="button" onClick={() => onDelete(a)} aria-label={`${t('admin.delete')} ${a.area}`} className="rounded-full px-3 py-1.5 text-sm font-bold text-ink-500 hover:bg-brand-50 hover:text-brand-700">{t('admin.delete')}</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {shown.length > limit && (
        <button type="button" onClick={() => setLimit(limit + PAGE * 2)} className="mx-auto mt-4 block rounded-full bg-white px-6 py-2.5 font-bold ring-1 ring-line hover:ring-brand-600">
          {t('admin.coverage.more', { n: shown.length - limit })}
        </button>
      )}
    </div>
  )
}
