import { useTranslation } from 'react-i18next'
import clsx from 'clsx'
import { clock, DAY, isOpenAt } from './hours.ts'

const STEP = 15
/** Uneven widths, like a printed barcode; fixed, so every label reads the same way. */
const WIDTHS = [3, 1, 2, 1, 1, 3, 2, 1, 2, 3, 1, 1]
const BARS = Array.from({ length: DAY / STEP }, (_, i) => ({ at: i * STEP, width: WIDTHS[(i * 5 + (i >> 2)) % WIDTHS.length] }))
const MARKS = [0, 360, 720, 1080, DAY]

/** The day as a barcode: tall bars are the hours the branch works, the red line is now. */
export function HoursBarcode({ hours, now }: { hours: [number, number] | null; now: number }) {
  const { t } = useTranslation()
  const time = (m: number) => clock(m, t('branches.am'), t('branches.pm'))
  const label = hours ? t('branches.hoursRange', { from: time(hours[0]), to: time(hours[1]) }) : t('branches.missing')

  return (
    <div dir="ltr" role="img" aria-label={`${t('branches.hours')}: ${label}`}>
      <div className="relative h-20">
        <div className="flex h-full items-start justify-between">
          {BARS.map(({ at, width }) => {
            const open = hours !== null && isOpenAt(hours, at)
            return <span key={at} style={{ width }} className={clsx('shrink-0 origin-top', open ? 'h-full bg-ink' : 'h-2/5 bg-line')} />
          })}
        </div>
        <span className="absolute -inset-y-1.5 w-0.5 -translate-x-1/2 bg-brand-600" style={{ left: `${(now / DAY) * 100}%` }}>
          <span className="absolute -top-1 left-1/2 size-2.5 -translate-x-1/2 rounded-full bg-brand-600" />
        </span>
      </div>
      <div className="mt-2.5 flex justify-between text-xs text-ink-500" aria-hidden>
        {MARKS.map((m) => (
          <span key={m} dir="auto">{time(m)}</span>
        ))}
      </div>
    </div>
  )
}
