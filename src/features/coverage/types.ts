export type DayKey = 'sat' | 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri'
export const WEEK: DayKey[] = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri']

/** One line of the "Remote Areas" sheet. `row` is its stable id inside a version (the sheet row number). */
export type RemoteAreaRow = {
  row: number
  agency: string
  branch: string
  area: string
  /** Column D as written: a place, an instruction ("لا تخدم الاستلام بالفرع فقط"), or empty. */
  pickup: string
  days: DayKey[]
  /** Added or changed from the dashboard rather than by an uploaded sheet. */
  manual?: 'added' | 'edited'
}
