import { useState } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { contains, lettersOf, needleOf } from '../coverage/contains.ts'
import { normalize } from '../coverage/text.ts'
import { arabicName, governorateOf } from '../branches/names.ts'
import type { AreaGroup, BranchInfo } from '../branches/types.ts'
import type { PlaceHit } from './placeSearch.ts'

type Props = { branch: BranchInfo; groups: AreaGroup[]; /** What was searched for on the way here. */ places: PlaceHit[]; onBack: () => void }

/** One branch by itself: its name on a red panel that stays in view, and every area it is responsible for, by city. */
export function BranchView({ branch, groups, places, onBack }: Props) {
  const { t } = useTranslation()
  const [filter, setFilter] = useState('')
  const name = arabicName(branch.code)
  const longest = Math.max(...name.split(' ').map((w) => w.length))
  const home = governorateOf(branch.code)
  const total = groups.reduce((n, g) => n + g.areas.length, 0)

  const needle = needleOf(normalize(filter))
  const matches = (text: string) => contains(needle, lettersOf(text), new Set(), () => false) !== null
  const searched = (g: AreaGroup) => places.some((p) => p.group === g)
  const cities = groups
    .map((group) => ({ group, areas: !needle.flat || matches(group.city) ? group.areas : group.areas.filter(matches) }))
    .filter(({ group, areas }) => !needle.flat || areas.length > 0 || matches(group.city))
    .sort((a, b) => Number(searched(b.group)) - Number(searched(a.group)) || b.group.areas.length - a.group.areas.length)

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] lg:items-start">
      <section aria-labelledby="branch" style={{ viewTransitionName: 'branch' }} className="flex flex-col rounded-[2rem] bg-brand-600 p-6 text-white sm:p-8 lg:sticky lg:top-28 lg:min-h-[calc(100dvh-9rem)] xl:top-20 xl:min-h-[calc(100dvh-6.5rem)]">
        <button type="button" onClick={onBack} className="-ms-2 flex min-h-11 items-center gap-2 self-start rounded-full px-2 text-lg font-bold hover:bg-brand-700">
          <svg viewBox="0 0 24 24" className="size-5 ltr:-scale-x-100" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M5 12h14m-6-6 6 6-6 6" />
          </svg>
          {t('areas.back')}
        </button>
        <div className="my-8 [container-type:inline-size] lg:my-auto">
          {home && home !== name && <p className="text-xl">{home}</p>}
          <h1 id="branch" className="font-bold text-balance" style={{ fontSize: `clamp(2.5rem, ${Math.round(100 / (longest * 0.62))}cqw, 7rem)`, lineHeight: 1.2 }}>{name}</h1>
          <p className="mt-4 text-xl font-bold">
            {(total > 0 || !groups.length) && t('areas.count', { count: total })} {groups.length > 0 && t('areas.cities', { count: groups.length })}
          </p>
        </div>
        <div className="space-y-4">
          {total > 12 && (
            <label className="flex items-center gap-3 rounded-full bg-white px-5 text-ink">
              <span className="sr-only">{t('areas.inBranch')}</span>
              <svg viewBox="0 0 24 24" className="size-5 shrink-0 text-ink-500" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input type="search" autoComplete="off" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={t('areas.inBranch')} className="h-13 min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-ink-500" />
            </label>
          )}
          <Link to={`/branches?b=${encodeURIComponent(branch.code)}`} className="flex min-h-12 items-center justify-center rounded-full border-2 border-white px-5 text-lg font-bold transition-colors hover:bg-white hover:text-brand-700">{t('areas.details')}</Link>
        </div>
      </section>

      {cities.length ? (
        <div className="gap-4 sm:columns-2">
          {cities.map(({ group: g, areas }) => {
            const hits = new Set(places.filter((p) => p.group === g && p.kind === 'area').map((p) => p.name))
            return (
              <section key={g.governorate + g.city} className="mb-4 break-inside-avoid rounded-[1.75rem] bg-white p-6">
                <div className="flex items-baseline justify-between gap-4">
                  <h2 className="text-2xl font-bold">
                    {g.city}
                    {g.governorate !== home && g.governorate !== g.city && <> <span className="text-base font-normal text-ink-500">{g.governorate}</span></>}
                  </h2>
                  {g.areas.length > 0 && <span className="text-2xl font-bold text-brand-600 tabular-nums">{g.areas.length}</span>}
                </div>
                {g.areas.length ? (
                  <ul className="mt-3 columns-2 gap-x-5 leading-7 text-ink-700">
                    {[...areas.filter((a) => hits.has(a)), ...areas.filter((a) => !hits.has(a))].map((a, i) => (
                      <li key={i} className="break-inside-avoid break-words">{hits.has(a) ? <mark className="rounded-lg bg-brand-600 px-2 py-0.5 font-bold text-white">{a}</mark> : a}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-ink-500">{t('areas.cityOnly')}</p>
                )}
              </section>
            )
          })}
        </div>
      ) : (
        <p className="p-6 text-xl">{filter ? t('areas.inBranchNone', { q: filter }) : t('areas.noAreas')}</p>
      )}
    </div>
  )
}
