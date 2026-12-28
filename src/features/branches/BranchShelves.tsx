import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'
import { isOpenAt } from './hours.ts'
import { arabicName, governorateOf, splitCode } from './names.ts'
import type { BranchInfo } from './types.ts'

type StickerProps = { branch: BranchInfo; active: boolean; now: number; note?: string; onPick: (code: string) => void }

/** A small routing sticker. The dot says whether the branch is inside its working hours. */
export function Sticker({ branch, active, now, note, onPick }: StickerProps) {
  const { t } = useTranslation()
  const { zone } = splitCode(branch.code)
  const open = branch.hours && isOpenAt(branch.hours, now)
  return (
    <button
      type="button"
      onClick={() => onPick(branch.code)}
      aria-pressed={active}
      className={clsx('flex min-h-11 max-w-full items-stretch overflow-hidden rounded-md text-start ring-1 transition-colors ring-inset', active ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white ring-line hover:ring-ink')}
    >
      {zone && (
        <span dir="ltr" lang="en" className={clsx('text-display grid w-10 shrink-0 place-items-center text-sm', active ? 'bg-brand-800' : 'bg-ink text-white')}>{zone}</span>
      )}
      <span className="flex min-w-0 items-center gap-2 px-3 py-1.5">
        <span className="min-w-0">
          <span className="block font-bold">{arabicName(branch.code)}</span>
          {note && <span className={clsx('block text-sm', active ? 'text-white/85' : 'text-ink-500')}>{note}</span>}
        </span>
        {branch.hours && <span role="img" aria-label={t(open ? 'branches.openNow' : 'branches.closedNow')} className={clsx('size-2 shrink-0 rounded-full', open ? 'bg-emerald-500' : 'bg-ink-300')} />}
      </span>
    </button>
  )
}

/** Every branch, sorted onto one shelf per governorate like parcels in a sorting centre. */
export function BranchShelves({ list, active, now, onPick }: { list: BranchInfo[]; active: string | null; now: number; onPick: (code: string) => void }) {
  const { t } = useTranslation()
  const shelves = useMemo(() => {
    const m = new Map<string, BranchInfo[]>()
    for (const b of list) {
      const g = governorateOf(b.code) ?? ''
      m.set(g, [...(m.get(g) ?? []), b])
    }
    const rank = (g: string) => (g === 'إدارات' ? -2 : g === '' ? -1 : m.get(g)!.length)
    return [...m].sort(([a], [b]) => rank(b) - rank(a) || a.localeCompare(b, 'ar'))
  }, [list])

  // Governorates with a branch or two share a row, so the wall stays short enough to scan.
  const wide = shelves.filter(([, b]) => b.length > 2)
  const small = shelves.filter(([, b]) => b.length <= 2)

  const shelf = ([governorate, branches]: [string, BranchInfo[]], isWide: boolean) => (
    <div key={governorate} className={clsx('grid content-start gap-x-6 gap-y-3 border-t-2 border-ink py-4', isWide && 'md:grid-cols-[11rem_1fr]')}>
      <dt className={clsx('flex items-baseline gap-2 text-lg font-bold', isWide && 'md:pt-1.5')}>
        {governorate || t('branches.otherGovernorate')}
        {isWide && <span className="text-sm font-normal text-ink-500">{branches.length}</span>}
      </dt>
      <dd className="flex min-w-0 flex-wrap gap-2">
        {branches.map((b) => (
          <Sticker key={b.code} branch={b} active={b.code === active} now={now} onPick={onPick} />
        ))}
      </dd>
    </div>
  )

  return (
    <>
      {wide.length > 0 && <dl>{wide.map((s) => shelf(s, true))}</dl>}
      {small.length > 0 && <dl className="grid grid-cols-2 gap-x-6 md:grid-cols-3 lg:grid-cols-4">{small.map((s) => shelf(s, false))}</dl>}
    </>
  )
}
