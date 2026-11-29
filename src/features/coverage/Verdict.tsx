import { AnimatePresence, motion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'
import { Mascot } from '@/components/brand/Mascot'
import { AreaCard } from './AreaCard.tsx'
import type { SearchResult } from './areaSearch.ts'
import { branchName } from './branches.ts'

type Props = { result: SearchResult; onPick: (name: string) => void }

/** The answer for the current search: served / not served (with the warning) / did you mean. */
export function Verdict({ result, onPick }: Props) {
  const { t } = useTranslation()
  const { verdict, matches, pickupFor, query } = result
  const exact = matches.filter((m) => m.kind === 'exact')
  const related = matches.filter((m) => m.kind !== 'exact')
  const allLimited = exact.length > 0 && exact.every((m) => m.info.mode === 'limited')

  return (
    <AnimatePresence mode="wait">
      <motion.div key={verdict + (verdict === 'empty' ? '' : query)} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8, transition: { duration: 0.12 } }} className="space-y-5">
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
                {exact.length > 1 && <p className="mt-2 text-sm opacity-85">{t('coverage.multiple', { count: exact.length })}</p>}
              </div>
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
          </div>
        )}

        {/* Exact hits: full cards */}
        {exact.length > 0 && (
          <div className={clsx('grid gap-4', exact.length > 1 && 'xl:grid-cols-2')}>
            {exact.map((m, i) => (
              <AreaCard key={m.info.row} area={m.info} index={i} />
            ))}
          </div>
        )}

        {/* Suggestions (did you mean / related names) */}
        {related.length > 0 && (
          <div className="rounded-[1.75rem] bg-white p-5 ring-1 ring-line">
            <p className="text-sm font-bold text-ink-700">{verdict === 'unsure' ? t('coverage.didYouMean') : t('coverage.related')}</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {related.slice(0, 18).map((m) => (
                <li key={m.info.row}>
                  <button
                    type="button"
                    onClick={() => onPick(m.info.area)}
                    className="group flex items-center gap-2 rounded-2xl bg-cream px-3.5 py-2 text-start ring-1 ring-transparent transition hover:bg-white hover:ring-brand-200"
                  >
                    <span className={clsx('size-2 shrink-0 rounded-full', m.info.mode === 'limited' ? 'bg-amber-500' : 'bg-brand-600')} />
                    <span className="font-semibold">{m.info.area.length > 60 ? `${m.info.area.slice(0, 60)}…` : m.info.area}</span>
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
                    {a.area.length > 40 ? `${a.area.slice(0, 40)}…` : a.area}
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
    </AnimatePresence>
  )
}
