import { useTranslation } from 'react-i18next'
import type { PlaceHit } from './placeSearch.ts'
import type { AreaGroup } from './types.ts'

type Props = { groups: AreaGroup[]; places: PlaceHit[]; /** The branch's own governorate, left unsaid. */ home: string | null }

/** Everything a branch serves: one line per city, opening onto its areas. The searched city comes first, open. */
export function BranchAreas({ groups, places, home }: Props) {
  const { t } = useTranslation()
  const searched = (g: AreaGroup) => places.some((p) => p.group === g)
  const ordered = [...groups].sort((a, b) => Number(searched(b)) - Number(searched(a)))
  const total = groups.reduce((n, g) => n + g.areas.length, 0)

  return (
    <section className="mt-8 border-t border-line pt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h3 className="text-lg font-bold">{t('branches.areasTitle')}</h3>
        {total > 0 && <p className="text-ink-500">{t('branches.areaCount', { count: total })}</p>}
      </div>
      {!groups.length && <p className="mt-1 text-ink-500">{t('branches.noAreas')}</p>}
      {ordered.map((g) => {
        const title = (
          <>
            <span className="font-bold">{g.city}</span>{' '}
            {g.governorate !== home && g.governorate !== g.city && <span className="ms-1 text-sm text-ink-500">{g.governorate}</span>}
          </>
        )
        if (!g.areas.length) return <p key={g.governorate + g.city} className="flex min-h-11 items-center">{title}</p>
        const hits = new Set(places.filter((p) => p.group === g && p.kind === 'area').map((p) => p.name))
        const areas = [...hits, ...g.areas.filter((a) => !hits.has(a))]
        return (
          <details key={g.governorate + g.city} open={groups.length === 1 || searched(g)} className="group">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-lg hover:text-brand-700 [&::-webkit-details-marker]:hidden">
              <span className="min-w-0 flex-1">{title}</span>
              <span className="text-sm text-ink-500 tabular-nums">{g.areas.length}</span>
              <svg viewBox="0 0 24 24" className="size-4 shrink-0 text-ink-500 transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="m6 9 6 6 6-6" />
              </svg>
            </summary>
            <ul className="columns-2 gap-x-6 pb-4 text-[0.95rem] leading-7 text-ink-700 sm:columns-3">
              {areas.map((a, i) => (
                <li key={i} className="break-inside-avoid break-words">
                  {hits.has(a) ? <mark className="rounded-md bg-brand-100 px-1.5 py-0.5 font-bold text-brand-800">{a}</mark> : a}
                </li>
              ))}
            </ul>
          </details>
        )
      })}
    </section>
  )
}
