import type { Grid } from '../coverage/sheetParser.ts'
import { hasArabic, normalize } from '../coverage/text.ts'
import { branchKey, splitCode } from './names.ts'
import type { AreaGroup, BranchInfo } from './types.ts'

export type AreaIssueCode = 'two-branches' | 'unknown-branch' | 'no-areas' | 'shared-code' | 'internal' | 'incomplete' | 'duplicate'
export type AreaIssue = { code: AreaIssueCode; text: string; branches: string[] }
export type ParsedAreas = { ok: true; groups: AreaGroup[]; count: number; issues: AreaIssue[] } | { ok: false }

type Column = 'governorate' | 'city' | 'area' | 'branch' | 'segment'
const HEADERS: [Column, RegExp][] = [
  ['governorate', /^(province|governorate|(ال)?محافظه)/],
  ['city', /^(city|(ال)?مدينه)/],
  ['area', /^(district|county|area|(ال)?منطقه)/],
  ['branch', /^(branch|br( |$)|(ال)?فرع|اسم (ال)?فرع)/],
  ['segment', /segment/],
]
const clean = (s = '') => s.replace(/\s+/g, ' ').trim()
const byName = new Intl.Collator('ar', { numeric: true }).compare

/** Reads the area → branch sheet ("Second segment code"). Spelling is kept as written; only exact repeats are folded. */
export function parseAreaSheet(grid: Grid, info: BranchInfo[]): ParsedAreas {
  const columns = new Map<Column, number>()
  const start = grid.slice(0, 10).findIndex((line) => {
    columns.clear()
    line.forEach((cell, c) => {
      const col = HEADERS.find(([, re]) => re.test(normalize(cell)))?.[0]
      if (col && !columns.has(col)) columns.set(col, c)
    })
    return (['governorate', 'city', 'area', 'branch'] as const).every((c) => columns.has(c))
  })
  if (start === -1) return { ok: false }

  const groups = new Map<string, AreaGroup>()
  const issues: AreaIssue[] = []
  const seen = new Set<string>()
  const owners = new Map<string, { text: string; branches: Map<string, string> }>()
  const segments = new Map<string, Map<string, string>>()
  let count = 0

  for (const [i, line] of grid.slice(start + 1).entries()) {
    const at = (c: Column) => clean(line[columns.get(c) ?? -1])
    const [governorate, city, area, branch, segment] = [at('governorate'), at('city'), at('area'), at('branch'), at('segment')]
    if (!governorate && !city && !area && !branch) continue
    const text = [area, city, governorate].filter(Boolean).join('، ')
    if (!governorate || !city || !branch) {
      issues.push({ code: 'incomplete', text: `${start + i + 2}: ${text || branch}`, branches: [] })
      continue
    }
    // "noname", "Hqbr": bookkeeping rows, not places a customer lives in.
    if (!hasArabic(city)) {
      issues.push({ code: 'internal', text: city, branches: [branch] })
      continue
    }
    const key = branchKey(branch)
    const row = JSON.stringify([governorate, city, area, key])
    if (seen.has(row)) {
      issues.push({ code: 'duplicate', text, branches: [branch] })
      continue
    }
    seen.add(row)
    count++

    const id = JSON.stringify([governorate, city, key])
    const group = groups.get(id) ?? { governorate, city, branch, areas: [], unnamed: false }
    if (area) group.areas.push(area)
    else group.unnamed = true
    groups.set(id, group)

    if (area) {
      const place = JSON.stringify([governorate, city, area].map(normalize))
      const owner = owners.get(place) ?? { text, branches: new Map() }
      owner.branches.set(key, branch)
      owners.set(place, owner)
    }
    if (segment) segments.set(segment, (segments.get(segment) ?? new Map()).set(key, branch))
  }

  for (const { text, branches } of owners.values()) if (branches.size > 1) issues.push({ code: 'two-branches', text, branches: [...branches.values()] })
  for (const [segment, branches] of segments) if (branches.size > 1) issues.push({ code: 'shared-code', text: segment, branches: [...branches.values()] })
  const inSheet = new Map([...groups.values()].map((g) => [branchKey(g.branch), g.branch]))
  const inInfo = new Set(info.map((b) => branchKey(b.code)))
  for (const [key, branch] of inSheet) if (!inInfo.has(key)) issues.push({ code: 'unknown-branch', text: '', branches: [branch] })
  for (const b of info) if (splitCode(b.code).zone && !inSheet.has(branchKey(b.code))) issues.push({ code: 'no-areas', text: '', branches: [b.code] })

  const sorted = [...groups.values()].sort((a, b) => byName(a.governorate, b.governorate) || byName(a.city, b.city) || byName(a.branch, b.branch))
  for (const g of sorted) g.areas.sort(byName)
  return { ok: true, groups: sorted, count, issues }
}

/**
 * Joins the two sheets: areas point at the branch codes of the branches sheet, and a branch that
 * only the areas sheet knows still gets an (empty) entry, so its areas can be found.
 */
export function linkAreas(info: BranchInfo[], groups: AreaGroup[] | null) {
  if (!groups) return { info, groups: [] }
  const codes = new Map(info.map((b) => [branchKey(b.code), b.code]))
  const extra: BranchInfo[] = []
  const linked = groups.map((g) => {
    const key = branchKey(g.branch)
    if (!codes.has(key)) {
      codes.set(key, g.branch)
      extra.push({ code: g.branch, region: '', address: '', map: '', hours: null })
    }
    return { ...g, branch: codes.get(key)! }
  })
  return { info: extra.length ? [...info, ...extra] : info, groups: linked }
}
