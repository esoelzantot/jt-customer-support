import clsx from 'clsx'
import { arabicName, governorateOf } from './names.ts'
import type { BranchInfo } from './types.ts'

type Props = { list: BranchInfo[]; hovered: string | null; onHover: (code: string | null) => void; onPick: (code: string) => void }

export function BranchList({ list, hovered, onHover, onPick }: Props) {
  return (
    <ul>
      {list.map(({ code }) => {
        const [name, governorate] = [arabicName(code), governorateOf(code)]
        return (
          <li key={code}>
            <button
              type="button"
              onClick={() => onPick(code)}
              onMouseEnter={() => onHover(code)}
              onMouseLeave={() => onHover(null)}
              onFocus={() => onHover(code)}
              onBlur={() => onHover(null)}
              className={clsx('flex min-h-12 w-full items-baseline gap-3 py-2 text-start text-2xl font-bold transition-colors', hovered === code && 'text-brand-700')}
            >
              {name}
              {governorate !== name && <span className="text-base font-normal text-ink-500">{governorate}</span>}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
