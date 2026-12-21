import { canonicalAgency, canonicalBranch, isKnownBranch } from './branches.ts'
import { normalize } from './text.ts'
import { WEEK, type DayKey, type RemoteAreaRow } from './types.ts'

export type Grid = string[][]

export type IssueCode = 'no-area' | 'no-branch' | 'no-pickup' | 'duplicate' | 'bad-day' | 'new-branch'
export type Issue = { code: IssueCode; row: number; detail: string }

type Column = 'agency' | 'branch' | 'area' | 'pickup' | DayKey
export type ParsedSheet =
  | { ok: true; rows: RemoteAreaRow[]; issues: Issue[] }
  | { ok: false; missing: Column[]; found: string[] }

const clean = (s: string) => s.replace(/\\/g, '/').replace(/\s+/g, ' ').trim()

/** Header → column. Order matters: "Nearest Pickup Point (If it's dangerous area)" also says "area". */
const HEADERS: [Column, RegExp][] = [
  ['pickup', /pickup|pick up|نقطه (ال)?استلام|مكان (ال)?استلام/],
  ['agency', /^agency|^region|ريجن|^(ال)?منطقه (ال)?رييسيه/],
  ['branch', /^br( |$)|branch|(^| )(ال)?فرع/],
  ['area', /^zone|remote dangerous|^area|اسم (ال)?منطقه|^(ال)?منطقه|^(ال)?مناطق/],
  ['sat', /^sat|(ال)?سبت/],
  ['sun', /^sun|(ال)?احد$/],
  ['mon', /^mon|(ال)?ا[تث]نين/],
  ['tue', /^tue|(ال)?[تث]لا[تث]ا?/],
  ['wed', /^wed|(ال)?اربعا?/],
  ['thu', /^thu|(ال)?خميس/],
  ['fri', /^fri|(ال)?جمعه/],
]
const REQUIRED: Column[] = ['area', 'branch', 'pickup', ...WEEK]

const columnOf = (header: string) => {
  const h = normalize(header)
  return h ? (HEADERS.find(([, re]) => re.test(h))?.[0] ?? null) : null
}

/** Headers may span two rows (day names sit under a merged "Serving Days" cell). */
function findHeader(grid: Grid) {
  let best: { columns: Map<Column, number>; lastRow: number } | null = null
  for (let r = 0; r < Math.min(grid.length, 15); r++) {
    const columns = new Map<Column, number>()
    let lastRow = r
    for (const at of [r, r + 1]) {
      let added = 0
      ;(grid[at] ?? []).forEach((cell, c) => {
        const col = columnOf(cell)
        if (!col || columns.has(col) || [...columns.values()].includes(c)) return
        columns.set(col, c)
        added++
      })
      if (added && at > r) lastRow = at
    }
    // The same labels repeated on the next row (merged header) belong to the header too.
    const next = grid[r + 1] ?? []
    if ([...columns].some(([col, c]) => next[c] && columnOf(next[c]) === col)) lastRow = r + 1
    if (!best || columns.size > best.columns.size) best = { columns, lastRow }
  }
  return best
}

const YES = new Set(['1', 'true', 'yes', 'y', 'نعم', 'اه', 'x', '✓', '✔', '√'])
const NO = new Set(['', '0', 'false', 'no', 'n', 'لا', '-', '✗', '×'])

/** Turns a raw sheet into rows plus everything an admin should look at before publishing. */
export function parseSheet(grid: Grid): ParsedSheet {
  const header = findHeader(grid)
  const missing = REQUIRED.filter((c) => !header?.columns.has(c))
  if (!header || missing.length) return { ok: false, missing, found: [...new Set((grid.slice(0, 3).flat()).map(clean).filter(Boolean))].slice(0, 20) }

  const at = (line: string[], col: Column) => clean(line[header.columns.get(col) ?? -1] ?? '')
  const rows: RemoteAreaRow[] = []
  const issues: Issue[] = []
  const seen = new Set<string>()
  const newBranches = new Set<string>()

  for (let i = header.lastRow + 1; i < grid.length; i++) {
    const line = grid[i] ?? []
    const row = i + 1
    const area = at(line, 'area')
    const branch = canonicalBranch(at(line, 'branch'))
    const pickup = at(line, 'pickup')
    if (!area) {
      if (pickup || branch) issues.push({ code: 'no-area', row, detail: branch || pickup })
      continue
    }

    const days: DayKey[] = []
    for (const d of WEEK) {
      const v = at(line, d).toLowerCase()
      if (YES.has(v) || (Number(v) > 0 && v !== '')) days.push(d)
      else if (!NO.has(v)) issues.push({ code: 'bad-day', row, detail: `${area}: ${v}` })
    }

    const key = [normalize(area), branch, normalize(pickup), days.join()].join('|')
    if (seen.has(key)) {
      issues.push({ code: 'duplicate', row, detail: area })
      continue
    }
    seen.add(key)

    if (!branch) issues.push({ code: 'no-branch', row, detail: area })
    else if (!isKnownBranch(branch) && !newBranches.has(branch)) {
      newBranches.add(branch)
      issues.push({ code: 'new-branch', row, detail: branch })
    }
    if (!pickup && !days.length) issues.push({ code: 'no-pickup', row, detail: area })
    rows.push({ row, agency: canonicalAgency(at(line, 'agency')), branch, area, pickup, days })
  }
  return { ok: true, rows, issues }
}

/* ---------- What changes if this is published ---------- */

export type RowChange = { before: RemoteAreaRow; after: RemoteAreaRow }
export type SheetDiff = { added: RemoteAreaRow[]; removed: RemoteAreaRow[]; changed: RowChange[]; same: number }

const placeKey = (r: RemoteAreaRow) => `${normalize(r.area)}|${r.branch}`
const fullKey = (r: RemoteAreaRow) => `${placeKey(r)}|${normalize(r.pickup)}|${r.days.join()}`

/** The same name can appear on several lines, so identical lines pair up first, then same place, then the rest. */
export function diffRows(beforeRows: RemoteAreaRow[], after: RemoteAreaRow[]): SheetDiff {
  // Losing one of two identical lines changes nothing for anyone.
  const before = [...new Map(beforeRows.map((r) => [fullKey(r), r])).values()]
  const bucket = (rows: RemoteAreaRow[], key: (r: RemoteAreaRow) => string) => {
    const m = new Map<string, RemoteAreaRow[]>()
    for (const r of rows) m.set(key(r), [...(m.get(key(r)) ?? []), r])
    return m
  }
  const same = bucket(before, fullKey)
  const rest: RemoteAreaRow[] = []
  let identical = 0
  for (const r of after) {
    if (same.get(fullKey(r))?.shift()) identical++
    else rest.push(r)
  }
  const left = bucket([...same.values()].flat(), placeKey)
  const added: RemoteAreaRow[] = []
  const changed: RowChange[] = []
  for (const r of rest) {
    const was = left.get(placeKey(r))?.shift()
    if (was) changed.push({ before: was, after: r })
    else added.push(r)
  }
  return { added, removed: [...left.values()].flat(), changed, same: identical }
}
