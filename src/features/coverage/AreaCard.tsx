import { useState } from 'react'
import { motion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import clsx from 'clsx'
import { todayInEgypt, type AreaInfo } from './areaSearch.ts'
import { agencyName, branchName } from './branches.ts'
import { WEEK, type DayKey } from './types.ts'

function PinIcon(props: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden {...props}>
      <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </svg>
  )
}

function BranchIcon(props: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden {...props}>
      <path d="M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6" />
    </svg>
  )
}

/** Sat→Fri pills; serving days filled, today ringed. */
export function WeekStrip({ days, everyNDays, timesPerWeek }: Pick<AreaInfo, 'days' | 'everyNDays' | 'timesPerWeek'> & { days: DayKey[] }) {
  const { t } = useTranslation()
  const today = todayInEgypt()
  const servesToday = days.includes(today)
  return (
    <div>
      <ol className="grid grid-cols-7 gap-1.5">
        {WEEK.map((d, i) => {
          const on = days.includes(d)
          return (
            <motion.li
              key={d}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.035 }}
              className={clsx(
                'relative rounded-xl py-2 text-center text-xs font-bold transition-colors',
                on ? 'bg-ink text-white' : 'bg-cream text-ink-300',
                d === today && 'ring-2 ring-brand-600 ring-offset-2',
              )}
              title={on ? t('coverage.dayOn') : t('coverage.dayOff')}
            >
              {t(`coverage.days.${d}`)}
            </motion.li>
          )
        })}
      </ol>
      <p className="mt-2 text-xs text-ink-500">
        {everyNDays
          ? t('coverage.everyN', { n: everyNDays })
          : timesPerWeek
            ? t('coverage.perWeek', { count: timesPerWeek })
          : days.length === 0
            ? t('coverage.noDays')
            : days.length === 7
              ? t('coverage.allDays')
              : servesToday
                ? t('coverage.todayYes')
                : t('coverage.todayNo')}
      </p>
    </div>
  )
}

/** Customer-facing sentence the agent can paste. */
function customerMessage(t: TFunction, a: AreaInfo, points: string[]) {
  const dayList = a.days.map((d) => t(`coverage.daysLong.${d}`)).join(t('coverage.and'))
  const branch = branchName(a.branch)
  if (a.mode === 'limited') {
    if (a.everyNDays) return t('coverage.msg.limitedEvery', { area: a.area, n: a.everyNDays })
    if (a.timesPerWeek) return t('coverage.msg.limitedPerWeek', { area: a.area, count: a.timesPerWeek })
    return t('coverage.msg.limitedDays', { area: a.area, days: dayList || t('coverage.specificDays') })
  }
  const where = points.length ? t('coverage.msg.pointOrBranch', { point: points.join(t('coverage.or')), branch }) : branch
  const base = t('coverage.msg.noDelivery', { area: a.area, where })
  return a.days.length && a.days.length < 7 ? `${base} ${t('coverage.msg.onDays', { days: dayList })}` : base
}

/** One place. `lines` are its rows in the sheet: same area, branch and days, one per pickup point. */
export function AreaCard({ lines, index = 0 }: { lines: AreaInfo[]; index?: number }) {
  const { t } = useTranslation()
  const area = lines[0]
  const points = [...new Set(lines.flatMap((l) => l.pickupPoint ?? []))]
  const instructions = [...new Set(lines.flatMap((l) => l.instruction ?? []))]
  const [copied, setCopied] = useState(false)
  const limited = area.mode === 'limited'

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(customerMessage(t, area, points))
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      /* clipboard blocked */
    }
  }

  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 6) * 0.06, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="overflow-hidden rounded-[1.75rem] bg-white shadow-card ring-1 ring-line"
    >
      <header className={clsx('flex items-start gap-4 p-5', limited ? 'bg-amber-50' : 'bg-brand-50')}>
        <span className={clsx('grid size-12 shrink-0 place-items-center rounded-2xl text-2xl', limited ? 'bg-amber-400' : 'bg-brand-600 text-white')} aria-hidden>
          {limited ? '🕒' : '⛔'}
        </span>
        <div className="min-w-0 flex-1">
          <p className={clsx('text-xs font-bold', limited ? 'text-amber-800' : 'text-brand-700')}>{limited ? t('coverage.badgeLimited') : t('coverage.badgeNoDelivery')}</p>
          <h3 className="mt-0.5 text-xl font-bold leading-snug sm:text-2xl">{area.area}</h3>
          <p className="mt-1 text-sm text-ink-500">{agencyName(area.agency)}</p>
        </div>
      </header>

      <div className="grid gap-4 p-5 sm:grid-cols-2">
        {/* Pickup */}
        <div className="rounded-2xl bg-cream p-4">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-ink-500">
            <PinIcon className="size-4 text-brand-600" />
            {points.length > 1 ? t('coverage.nearestPoints') : t('coverage.nearestPoint')}
          </p>
          {points.length > 1 ? (
            <ul className="mt-1.5 space-y-1">
              {points.map((p) => (
                <li key={p} className="flex gap-2 text-lg font-bold leading-snug before:mt-2.5 before:size-1.5 before:shrink-0 before:rounded-full before:bg-brand-600">
                  {p}
                </li>
              ))}
            </ul>
          ) : points.length === 1 ? (
            <p className="mt-1.5 text-lg font-bold leading-snug">{points[0]}</p>
          ) : area.branchOnly ? (
            <p className="mt-1.5 text-lg font-bold leading-snug">{t('coverage.branchOnly')}</p>
          ) : instructions.length ? (
            <p className="mt-1.5 font-semibold leading-7">{instructions.join(' · ')}</p>
          ) : (
            <p className="mt-1.5 text-ink-500">{t('coverage.noPoint')}</p>
          )}
          {points.length > 0 && instructions.length > 0 && <p className="mt-1 text-sm leading-6 text-ink-500">{instructions.join(' · ')}</p>}
        </div>

        {/* Branch */}
        <div className="rounded-2xl bg-cream p-4">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-ink-500">
            <BranchIcon className="size-4 text-brand-600" />
            {t('coverage.branch')}
          </p>
          <p className="mt-1.5 text-lg font-bold leading-snug">{branchName(area.branch)}</p>
          <p className="text-xs text-ink-500" dir="ltr">{area.branch}</p>
        </div>

        {/* Days */}
        <div className="sm:col-span-2">
          <p className="mb-2 text-sm font-semibold text-ink-500">{t('coverage.servingDays')}</p>
          <WeekStrip days={area.days} everyNDays={area.everyNDays} timesPerWeek={area.timesPerWeek} />
        </div>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3">
        <span className="text-xs text-ink-300" dir="ltr">Row {lines.map((l) => l.row).join(', ')}</span>
        <button
          type="button"
          onClick={copy}
          className={clsx(
            'inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition',
            copied ? 'bg-emerald-50 text-emerald-700' : 'bg-ink text-white hover:bg-brand-600',
          )}
        >
          {copied ? `✓ ${t('tickets.copied')}` : t('coverage.copyReply')}
        </button>
      </footer>
    </motion.article>
  )
}
