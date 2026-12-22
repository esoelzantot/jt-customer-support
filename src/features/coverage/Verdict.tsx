import { motion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'
import { Mascot } from '@/components/brand/Mascot'
import { AreaCard } from './AreaCard.tsx'
import { AreaList } from './AreaList.tsx'
import { groupByPlace, type AreaMatch, type SearchResult } from './areaSearch.ts'
import { branchName } from './branches.ts'

type Props = { result: SearchResult; onPick: (name: string) => void }

/** The same name under the same branch is offered once, however many lines it has. */
function uniquePlaces(list: AreaMatch[]) {
  const seen = new Set<string>()
  return list.filter((m) => {
    const key = `${m.info.area}|${m.info.branch}`
    return !seen.has(key) && seen.add(key)
  })
}

const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s)

/** The answer for the current search: served / not served (with the warning) / did you mean. */
export function Verdict({ result, onPick }: Props) {
  const { t } = useTranslation()
  const { verdict, matches, containing, within, pickupFor, understoodAs } = result
  const query = understoodAs ?? result.query
  const places = groupByPlace(matches.filter((m) => m.kind === 'exact').map((m) => m.info))
  // Each area shows up once: as a full card, then in the "contains" list, then as a suggestion.
  const carded = new Set(places.flat().map((a) => a.row))
  const listed = containing.filter((c) => !carded.has(c.info.row))
  const listedRows = new Set(listed.map((c) => c.info.row))
  const under = within.filter((a) => !carded.has(a.row) && !listedRows.has(a.row)).map((info) => ({ info }))
  const others = uniquePlaces(matches.filter((m) => m.kind !== 'exact' && !listedRows.has(m.info.row)))
  // Best guesses get a big button each; the rest are chips.
  const guesses = verdict === 'unsure' ? others.filter((m) => m.kind === 'near').slice(0, 3) : []
  const related = others.filter((m) => !guesses.includes(m)).slice(0, 14)
  const allLimited = places.length > 0 && places.every((p) => p[0].mode === 'limited')

  return (
      <motion.div key={verdict} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
        {understoodAs && (
          <p className="rounded-2xl bg-white px-4 py-3 ring-1 ring-line">
            ⌨️ {t('coverage.understoodAs')} <strong>«{understoodAs}»</strong>
          </p>
        )}

        {verdict === 'served' && (
          <div className="relative overflow-hidden rounded-[2rem] bg-emerald-500 p-6 text-ink shadow-[0_18px_40px_-18px_rgb(16_185_129/0.8)] sm:p-8">
            <div aria-hidden className="bg-speed-lines absolute inset-0 opacity-60" />
            <div className="relative flex flex-wrap items-center gap-6">
              <motion.span initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }} className="grid size-20 shrink-0 place-items-center rounded-full bg-white text-4xl text-emerald-600 shadow-lg">
                ✓
              </motion.span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold opacity-75">«{query}»</p>
                <h2 className="mt-1 text-3xl font-bold">{t('coverage.servedTitle')}</h2>
                <p className="mt-2 max-w-2xl leading-7">{t('coverage.servedBody')}</p>
                <p className="mt-2 text-sm opacity-75">{t('coverage.servedCaveat')}</p>
              </div>
            </div>
          </div>
        )}

        {verdict === 'not-served' && (
          <div
            role="alert"
            className={clsx(
              'relative overflow-hidden rounded-[2rem] p-6 sm:p-7',
              allLimited ? 'bg-amber-400 text-ink' : 'bg-brand-600 text-white shadow-brand',
            )}
          >
            <div aria-hidden className="bg-speed-lines absolute inset-0" />
            <div className="relative flex items-start gap-4">
              <motion.span
                animate={{ rotate: [0, -10, 10, -6, 0] }}
                transition={{ duration: 0.7, delay: 0.2 }}
                className={clsx('grid size-14 shrink-0 place-items-center rounded-2xl text-3xl', allLimited ? 'bg-white/70' : 'bg-white/15 ring-1 ring-white/30')}
                aria-hidden
              >
                ⚠️
              </motion.span>
              <div className="min-w-0 flex-1">
                <h2 className="text-2xl font-bold sm:text-3xl">{allLimited ? t('coverage.limitedTitle') : t('coverage.notServedTitle')}</h2>
                <p className="mt-2 max-w-3xl text-[1.0625rem] leading-8">{allLimited ? t('coverage.limitedBody') : t('coverage.notServedBody')}</p>
                {places.length > 1 && <p className="mt-2 text-sm opacity-85">{t('coverage.multiple', { count: places.length })}</p>}
              </div>
            </div>
          </div>
        )}

        {verdict === 'ambiguous' && (
          <div role="alert" className="rounded-[2rem] bg-white p-6 shadow-card ring-1 ring-line sm:p-7">
            <h2 className="text-2xl font-bold">{t('coverage.ambiguousTitle', { q: query })}</h2>
            <p className="mt-1 leading-7 text-ink-500">{t('coverage.ambiguousBody')}</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl bg-emerald-50 p-4 ring-1 ring-emerald-200">
                <p className="text-lg font-bold text-emerald-800">✓ {t('coverage.ambiguousTown', { q: query, gov: result.townGovernorate })}</p>
                <p className="mt-1 text-emerald-900">{t('coverage.ambiguousTownBody')}</p>
              </div>
              <div className="rounded-2xl bg-brand-50 p-4 ring-1 ring-brand-200">
                <p className="text-lg font-bold text-brand-800">⚠️ {t('coverage.ambiguousVillage', { branches: [...new Set(places.map((p) => branchName(p[0].branch)))].join('، ') })}</p>
                <p className="mt-1 text-brand-900">{t('coverage.ambiguousVillageBody')}</p>
              </div>
            </div>
          </div>
        )}

        {verdict === 'partial' && (
          <div className="flex items-start gap-4 rounded-[2rem] bg-amber-100 p-6 text-amber-950 sm:p-7">
            <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white text-3xl" aria-hidden>🔎</span>
            <div>
              <h2 className="text-2xl font-bold">{t('coverage.partialTitle')}</h2>
              <p className="mt-1 leading-7">{t('coverage.partialBody', { q: query })}</p>
            </div>
          </div>
        )}

        {verdict === 'region' && (
          <div className="flex items-start gap-4 rounded-[2rem] bg-amber-100 p-6 text-amber-950 sm:p-7">
            <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white text-3xl" aria-hidden>🗺️</span>
            <div>
              <h2 className="text-2xl font-bold">{t('coverage.regionTitle', { q: query })}</h2>
              <p className="mt-1 leading-7">{within.length ? t('coverage.regionBody') : t('coverage.regionEmpty')}</p>
            </div>
          </div>
        )}

        {verdict === 'latin' && (
          <div className="flex items-start gap-4 rounded-[2rem] bg-white p-6 shadow-card ring-1 ring-line sm:p-7">
            <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-amber-100 text-3xl" aria-hidden>⌨️</span>
            <div>
              <h2 className="text-2xl font-bold">{t('coverage.latinTitle')}</h2>
              <p className="mt-1 leading-7 text-ink-500">{t('coverage.latinBody')}</p>
            </div>
          </div>
        )}

        {verdict === 'unsure' && (
          <div className="rounded-[2rem] bg-white p-6 shadow-card ring-1 ring-line sm:p-7">
            <div className="flex items-start gap-4">
              <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-amber-100 text-3xl" aria-hidden>🤔</span>
              <div>
                <h2 className="text-2xl font-bold">{t('coverage.unsureTitle')}</h2>
                <p className="mt-1 leading-7 text-ink-500">{t('coverage.unsureBody', { q: query })}</p>
              </div>
            </div>
            {guesses.length > 0 && (
              <>
                <p className="mt-5 font-bold">{t('coverage.didYouMean')}</p>
                <ul className="mt-2 grid gap-2 lg:grid-cols-3">
                  {guesses.map((m) => (
                    <li key={m.info.row}>
                      <button
                        type="button"
                        onClick={() => onPick(m.info.area)}
                        className="flex h-full w-full items-center gap-3 rounded-2xl bg-cream p-4 text-start ring-1 ring-line transition hover:bg-white hover:shadow-card hover:ring-brand-600"
                      >
                        <span className={clsx('size-2.5 shrink-0 rounded-full', m.info.mode === 'limited' ? 'bg-amber-500' : 'bg-brand-600')} />
                        <span className="min-w-0">
                          <span className="block text-lg font-bold leading-snug">{short(m.info.area, 60)}</span>
                          <span className="block text-sm text-ink-500">{branchName(m.info.branch)}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}

        {/* Exact hits: full cards */}
        {places.length > 0 && (
          <div className={clsx('grid gap-4', places.length > 1 && 'xl:grid-cols-2')}>
            {places.map((lines, i) => (
              <AreaCard key={lines[0].row} lines={lines} index={i} />
            ))}
          </div>
        )}

        {listed.length > 0 && (
          <AreaList
            key={`in-${query}`}
            areas={listed}
            title={(count) => t(places.length ? 'coverage.list.alsoContaining' : 'coverage.list.containing', { q: query, count })}
            hint={verdict === 'served' ? t('coverage.list.servedHint', { q: query }) : t('coverage.list.hint')}
          />
        )}
        {under.length > 0 && <AreaList key={`under-${query}`} areas={under} title={(count) => t('coverage.list.under', { q: query, count })} hint={t('coverage.list.underHint')} />}

        {/* Suggestions (did you mean / related names) */}
        {related.length > 0 && (
          <div className="rounded-[1.75rem] bg-white p-5 ring-1 ring-line">
            <p className="text-sm font-bold text-ink-700">{t('coverage.related')}</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {related.map((m) => (
                <li key={m.info.row}>
                  <button
                    type="button"
                    onClick={() => onPick(m.info.area)}
                    className="group flex items-center gap-2 rounded-2xl bg-cream px-3.5 py-2 text-start ring-1 ring-transparent transition hover:bg-white hover:ring-brand-200"
                  >
                    <span className={clsx('size-2 shrink-0 rounded-full', m.info.mode === 'limited' ? 'bg-amber-500' : 'bg-brand-600')} />
                    <span className="font-semibold">{short(m.info.area, 60)}</span>
                    <span className="text-xs text-ink-500">· {branchName(m.info.branch)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* The searched place is a pickup point */}
        {pickupFor.length > 0 && (
          <div className="rounded-[1.75rem] bg-ink p-5 text-white">
            <p className="font-bold">📍 {t('coverage.pickupForTitle', { q: query, count: pickupFor.length })}</p>
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {pickupFor.slice(0, 40).map((a) => (
                <li key={a.row}>
                  <button type="button" onClick={() => onPick(a.area)} className="rounded-full bg-white/10 px-3 py-1 text-sm font-semibold ring-1 ring-white/15 transition hover:bg-brand-600">
                    {short(a.area, 40)}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {verdict === 'empty' && (
          <div className="flex flex-col items-center rounded-[2rem] bg-white px-6 py-12 text-center ring-1 ring-line">
            <Mascot className="w-32" />
            <p className="mt-6 text-xl font-bold">{t('coverage.emptyTitle')}</p>
            <p className="mt-1 max-w-md text-ink-500">{t('coverage.emptyBody')}</p>
          </div>
        )}
      </motion.div>
  )
}
