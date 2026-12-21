import { interpret } from './interpret.ts'
import type { DayKey, RemoteAreaRow } from './types.ts'

/** The dashboard form in plain choices; `composePickup` turns it back into the sheet's own wording. */
export type AreaForm = {
  area: string
  agency: string
  branch: string
  /** point: collect from a place · branch: branch only · limited: courier goes on set days · custom: column D verbatim */
  service: 'point' | 'branch' | 'limited' | 'custom'
  point: string
  everyNDays: string
  custom: string
  days: DayKey[]
}

const BRANCH_ONLY = 'لا تخدم الاستلام بالفرع فقط'
const ON_DAYS = 'تخدم في الأيام المحددة فقط'

export function composePickup(f: AreaForm) {
  const point = f.point.trim()
  if (f.service === 'custom') return f.custom.trim()
  if (f.service === 'branch') return BRANCH_ONLY
  if (f.service === 'point') return point
  const when = Number(f.everyNDays) > 0 ? `تخدم مره كل ${Math.round(Number(f.everyNDays))} أيام` : ON_DAYS
  return point ? `${point} (${when})` : when
}

export const emptyForm = (): AreaForm => ({ area: '', agency: '', branch: '', service: 'point', point: '', everyNDays: '', custom: '', days: [] })

export function toForm(row: RemoteAreaRow): AreaForm {
  const info = interpret(row)
  const base = { area: row.area, agency: row.agency, branch: row.branch, days: [...row.days], custom: row.pickup, point: info.pickupPoint ?? '', everyNDays: info.everyNDays ? String(info.everyNDays) : '' }
  if (info.branchOnly || (!row.pickup && !row.days.length)) return { ...base, service: 'branch' }
  if (info.mode === 'no-delivery' && info.pickupPoint === row.pickup) return { ...base, service: 'point' }
  const limited: AreaForm = { ...base, service: 'limited' }
  if (!row.pickup || (info.mode === 'limited' && composePickup(limited) === row.pickup)) return limited
  return { ...base, service: 'custom' }
}

export type FormError = 'area' | 'branch' | 'point' | 'days' | 'custom'
export function validateForm(f: AreaForm): Partial<Record<FormError, true>> {
  const e: Partial<Record<FormError, true>> = {}
  if (f.area.trim().length < 2) e.area = true
  if (!f.branch.trim()) e.branch = true
  if (f.service === 'point' && !f.point.trim()) e.point = true
  if (f.service === 'custom' && !f.custom.trim()) e.custom = true
  if (f.service === 'limited' && !(Number(f.everyNDays) > 0) && !f.days.length) e.days = true
  return e
}
