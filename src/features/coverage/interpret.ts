import { normalize } from './text.ts'
import type { RemoteAreaRow } from './types.ts'

export type Mode =
  /** Courier doesn't deliver inside: customer collects from the pickup point / branch. */
  | 'no-delivery'
  /** The sheet says the area IS served, but only on some days / a few times a week / part of it. */
  | 'limited'

export type AreaInfo = RemoteAreaRow & {
  mode: Mode
  /** Where to collect from, when column D names a place. */
  pickupPoint: string | null
  /** Column D as written, when it says more than the place itself. */
  instruction: string | null
  /** "Branch only": no pickup point other than the branch. */
  branchOnly: boolean
  /** "كل 3 أيام", "كل 48 ساعه" */
  everyNDays: number | null
  /** "مرتين اسبوعيا", "مره واحده في الاسبوع" */
  timesPerWeek: number | null
}

const NOT_SERVED = /(^| )(لا (ت|ي)خدم|غير مخدوم(ه)?|ممنوع)( |$)/
const SERVED = /(^| )(ت|ي)خدم( |$)/
const COLLECT = /(?:الاستلام|للاستلام|للأستلام)\s+(?:فقط\s+)?(?:في|فى|من|عند|على|علي)\s+(.+)$/
const COLLECT_AT_BRANCH = /الاستلام\s+بالفرع\s+(?!فقط)([^/].+)$/
const NEAREST = /(?:أقرب|اقرب)\s+مكان\s+(?:للاستلام|للأستلام)\s+(.+)$/
const BRANCH_ONLY = /^(لا تخدم )?(و )?الاستلام (بالفرع|من الفرع|في الفرع)( فقط)?$/

const tidyPlace = (s: string) => s.replace(/\s*(?:فقط|يوميا|يوميًا)\s*$/, '').replace(/^فقط\s+/, '').trim()

function frequency(n: string) {
  const hours = n.match(/كل (\d+) ساع/)
  const days = n.match(/كل (\d+) (?:ايام|يوم)/) ?? (/كل يومين/.test(n) ? ['', '2'] : null)
  const everyNDays = days ? Number(days[1]) : hours ? Math.max(1, Math.round(Number(hours[1]) / 24)) : null
  let timesPerWeek: number | null = null
  if (/اسبوع/.test(n)) {
    const times = n.match(/(\d+) مرات/)
    timesPerWeek = times ? Number(times[1]) : /مرتين/.test(n) ? 2 : /مره/.test(n) ? 1 : null
  }
  return { everyNDays, timesPerWeek }
}

/** Reads what a row means. Works on normalised text, so any spelling of the sheet's phrases counts. */
export function interpret(row: RemoteAreaRow): AreaInfo {
  const raw = row.pickup.trim()
  const n = normalize(raw)
  const notServed = NOT_SERVED.test(n)
  const saysServed = SERVED.test(n.replace(/لا (ت|ي)خدم/g, ''))
  const { everyNDays, timesPerWeek } = frequency(n)
  const branchOnly = BRANCH_ONLY.test(n)

  let pickupPoint: string | null = null
  if (raw && !branchOnly) {
    const beforeStatus = raw.match(/^([^()]+?)\s*\(\s*(?:لا\s+)?تخدم/)
    const nearest = raw.match(NEAREST)
    const collect = raw.match(COLLECT)
    const atBranch = raw.match(COLLECT_AT_BRANCH)
    if (beforeStatus) pickupPoint = beforeStatus[1].trim()
    else if (nearest) pickupPoint = tidyPlace(nearest[1])
    else if (collect) pickupPoint = tidyPlace(collect[1])
    else if (atBranch) pickupPoint = `الفرع: ${tidyPlace(atBranch[1])}`
    else if (!notServed && !saysServed) pickupPoint = raw
  }

  // No wording at all but with days ticked means the courier goes there on those days.
  const limited = !notServed && (saysServed || (!raw && row.days.length > 0))
  return {
    ...row,
    mode: limited ? 'limited' : 'no-delivery',
    pickupPoint,
    instruction: raw && !branchOnly && raw !== pickupPoint ? raw : null,
    branchOnly,
    everyNDays,
    timesPerWeek,
  }
}
