import clsx from 'clsx'
import { arabicName, governorateOf } from './names.ts'
import type { BranchInfo } from './types.ts'

type Props = { list: BranchInfo[]; hovered: string | null; onHover: (code: string | null) => void; onPick: (code: string) => void
  /** A quiet second line, e.g. the cities this branch serves. */
  note?: (code: string) => string
}

export function BranchList({ list, hovered, onHover, onPick, note }: Props) {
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
              className={clsx('min-h-12 w-full py-2 text-start text-2xl font-bold transition-colors', hovered === code && 'text-brand-700')}
            >
              {name}
              {!note && governorate !== name && <>{' '}<span className="ms-2 text-base font-normal text-ink-500">{governorate}</span></>}
              {note && <span className="line-clamp-2 text-base font-normal text-ink-500">{note(code)}</span>}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
