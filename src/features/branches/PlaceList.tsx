import { useTranslation } from 'react-i18next'
import clsx from 'clsx'
import { arabicName } from './names.ts'
import { whereOf, type PlaceHit } from './placeSearch.ts'

type Props = { list: PlaceHit[]; hovered: string | null; onHover: (code: string | null) => void; onPick: (place: PlaceHit) => void }

/** Place on one side, the branch that serves it on the other. */
export function PlaceList({ list, hovered, onHover, onPick }: Props) {
  const { t } = useTranslation()
  /** A city shared between branches: name some of its areas, so the agent can tell which branch it is. */
  const sample = ({ kind, group }: PlaceHit) => {
    if (kind !== 'city' || !list.some((o) => o.kind === 'city' && o.group !== group && o.group.city === group.city && o.group.governorate === group.governorate)) return null
    return group.areas.length ? t('branches.including', { list: group.areas.slice(0, 3).join('، ') }) : t('branches.unnamed')
  }
  return (
    <ul>
      {list.map((hit, i) => {
        const { branch } = hit.group
        const detail = sample(hit)
        return (
          <li key={i} className="border-b border-line last:border-0">
            <button
              type="button"
              onClick={() => onPick(hit)}
              onMouseEnter={() => onHover(branch)}
              onMouseLeave={() => onHover(null)}
              onFocus={() => onHover(branch)}
              onBlur={() => onHover(null)}
              className={clsx('flex min-h-16 w-full items-center justify-between gap-4 py-3 text-start transition-colors', hovered === branch && 'text-brand-700')}
            >
              <span className="min-w-0">
                <span className="block text-xl font-bold break-words">{hit.name}</span>
                <span className="block text-ink-500">{whereOf(hit)}</span>
                {detail && <span className="block text-sm text-ink-500">{detail}</span>}
              </span>
              <span className="max-w-[45%] shrink-0 text-end font-bold">{t('branches.brName', { name: arabicName(branch) })}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
