import { useTranslation } from 'react-i18next'
import clsx from 'clsx'
import { isOpenAt } from './hours.ts'
import { arabicName, governorateOf } from './names.ts'
import type { BranchInfo } from './types.ts'

type Props = { list: BranchInfo[]; now: number; hovered: string | null; onHover: (code: string | null) => void; onPick: (code: string) => void }

export function BranchList({ list, now, hovered, onHover, onPick }: Props) {
  const { t } = useTranslation()
  return (
    <ul className="-mx-3">
      {list.map((b) => {
        const open = b.hours && isOpenAt(b.hours, now)
        return (
          <li key={b.code}>
            <button
              type="button"
              onClick={() => onPick(b.code)}
              onMouseEnter={() => onHover(b.code)}
              onMouseLeave={() => onHover(null)}
              onFocus={() => onHover(b.code)}
              onBlur={() => onHover(null)}
              className={clsx('flex min-h-14 w-full items-center gap-3 rounded-2xl px-3 text-start transition-colors', hovered === b.code && 'bg-cream')}
            >
              <span className="text-lg font-bold">{arabicName(b.code)}</span>
              <span className="text-ink-500">{governorateOf(b.code) !== arabicName(b.code) && governorateOf(b.code)}</span>
              {b.hours && <span className={clsx('ms-auto shrink-0 text-sm', open ? 'font-semibold text-emerald-700' : 'text-ink-500')}>{t(open ? 'branches.open' : 'branches.closed')}</span>}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
