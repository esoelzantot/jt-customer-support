import type { Grid } from '../coverage/sheetParser.ts'
import { normalize } from '../coverage/text.ts'
import { parseHours } from './hours.ts'
import { arabicName, governorateOf, isNamed } from './names.ts'
import type { BranchInfo, Person, StaffByBranch } from './types.ts'

export type BranchIssueCode = 'new-branch' | 'duplicate' | 'no-manager' | 'no-supervisor' | 'no-address' | 'no-hours' | 'bad-hours' | 'bad-map' | 'map-no-pin' | 'same-address' | 'bad-email' | 'other-domain' | 'shared-email'
export type BranchIssue = { code: BranchIssueCode; branch: string; detail?: string }
type Column = 'region' | 'code' | 'mName' | 'mId' | 'mPhone' | 'mEmail' | 'sName' | 'sId' | 'sPhone' | 'sEmail' | 'map' | 'address' | 'hours'
export type ParsedBranches = { ok: true; info: BranchInfo[]; staff: StaffByBranch; issues: BranchIssue[] } | { ok: false; missing: Column[] }

/** Header → column. Order matters: "BR Google Address Location" also says "address". */
const HEADERS: [Column, RegExp][] = [
  ['map', /google|map/],
  ['address', /address/],
  ['hours', /hours/],
  ['sName', /(spv|supervisor).*name/],
  ['sId', /(spv|supervisor).*id/],
  ['sPhone', /(spv|supervisor).*phone/],
  ['sEmail', /(spv|supervisor).*mail/],
  ['mName', /(mng|manager).*name/],
  ['mId', /(mng|manager).*id/],
  ['mPhone', /(mng|manager).*phone/],
  ['mEmail', /(mng|manager).*mail/],
  ['region', /^(area|region|agency)/],
  ['code', /^(br|branch)( name)?$/],
]
const REQUIRED: Column[] = ['region', 'code', 'mName', 'mPhone', 'map', 'address', 'hours']
const REGIONS: Record<string, string> = { 'great cairo ag': 'cairo', 'great east ag': 'east', 'south ag': 'south', project: 'project', hub: 'hub' }
const UNITS: Record<string, string> = { project: 'Drop points', hub: 'HUB' }

const clean = (s = '') => s.replace(/\s+/g, ' ').trim()
const personName = (s: string) => clean(s.replace(/[@,]/g, ' '))
const phonesIn = (s: string) => (s.match(/\d[\d ]{8,}\d/g) ?? []).map((p) => p.replace(/ /g, ''))
export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)

/** Only real Google Maps links become clickable. */
export function mapLink(s: string) {
  try {
    const u = new URL(clean(s))
    return u.protocol === 'https:' && /^(maps\.app\.goo\.gl|goo\.gl|share\.google|(www\.|maps\.)?google\.com)$/.test(u.hostname) ? u.href : ''
  } catch {
    return ''
  }
}
/** Opens an area without a pin on the branch. */
export const isDoubtfulMap = (url: string) => /\/maps\/@/.test(url)

/** Words found in every other address. */
const COMMON = new Set(['شارع', 'بجوار', 'امام', 'خلف', 'من', 'رقم', 'العقار', 'مدرسه', 'مسجد', 'طريق', 'الطريق', 'منطقه', 'محافظه', 'مدينه', 'مول', 'الحي', 'محل', 'المحل', 'تجاري', 'التجاري', 'بالدور', 'الدور', 'الارضي'])
const words = (s: string) => new Set(normalize(s).split(' ').filter((w) => (w.length > 1 || /\d/.test(w)) && !COMMON.has(w)))
const sharedWords = (a: string, b: string) => [...words(a)].filter((w) => words(b).has(w)).length

/** Splits the branches sheet into what everyone may see and the staff contacts, plus everything worth checking. */
export function parseBranchSheet(grid: Grid): ParsedBranches {
  let columns = new Map<Column, number>()
  let start = 0
  for (let r = 0; r < Math.min(grid.length, 10); r++) {
    const found = new Map<Column, number>()
    grid[r].forEach((cell, c) => {
      const col = HEADERS.find(([, re]) => re.test(normalize(cell)))?.[0]
      if (col && !found.has(col)) found.set(col, c)
    })
    if (found.size > columns.size) [columns, start] = [found, r + 1]
  }
  const missing = REQUIRED.filter((c) => !columns.has(c))
  if (missing.length) return { ok: false, missing }

  const info: BranchInfo[] = []
  const staff: StaffByBranch = {}
  const issues: BranchIssue[] = []

  for (const line of grid.slice(start)) {
    const at = (c: Column) => clean(line[columns.get(c) ?? -1])
    const name = at('code')
    if (!name) continue
    const region = REGIONS[at('region').toLowerCase()] ?? at('region')
    const unit = UNITS[region]
    const code = unit ?? name
    const note = (issue: BranchIssueCode, detail?: string) => issues.push({ code: issue, branch: code, detail })

    const person = (role: string, p: 'm' | 's'): Person | null => {
      const full = personName(at(`${p}Name`))
      const phones = phonesIn(at(`${p}Phone`))
      if (!full && !phones.length) return null
      const written = at(`${p}Email`)
      const email = isEmail(written) ? written : ''
      if (written && (!email || email.includes('..'))) note('bad-email', written)
      else if (email && !/@jtexpress-eg\.com$/i.test(email)) note('other-domain', email)
      return { role, name: full, id: at(`${p}Id`), phones, email }
    }

    const known = info.find((b) => b.code === code)
    if (known && !unit) {
      note('duplicate')
      continue
    }
    const manager = person(unit ? name : 'manager', 'm')
    const supervisor = person('supervisor', 's')
    const people = [manager, supervisor].filter((p) => p !== null)
    if (people.length) staff[code] = [...(staff[code] ?? []), ...people]
    if (known) continue

    const map = mapLink(at('map'))
    const hours = parseHours(at('hours'))
    const b: BranchInfo = { code, region, address: at('address'), map, hours }
    info.push(b)
    if (unit) continue
    if (!isNamed(code)) note('new-branch')
    if (!manager) note('no-manager')
    if (!supervisor) note('no-supervisor')
    if (!b.address) note('no-address')
    if (!hours && at('hours')) {
      b.hoursText = at('hours')
      note('bad-hours', b.hoursText)
    } else if (!hours) note('no-hours')
    if (!map) note('bad-map', at('map'))
    else if (isDoubtfulMap(map)) {
      b.check = ['map']
      note('map-no-pin')
    }
  }

  // One address in two governorates: doubt the one whose address doesn't mention its own town.
  info.forEach((b, i) => {
    const twin = info.find((o, j) => j !== i && governorateOf(o.code) !== governorateOf(b.code) && sharedWords(b.address, o.address) >= 4)
    if (!twin) return
    const own = normalize(arabicName(b.code))
    if (normalize(b.address).includes(own)) return
    b.check = [...(b.check ?? []), 'address']
    issues.push({ code: 'same-address', branch: b.code, detail: twin.code })
  })
  const owners = new Map<string, Map<string, string>>()
  for (const [code, people] of Object.entries(staff))
    for (const p of people) if (p.email) owners.set(p.email.toLowerCase(), (owners.get(p.email.toLowerCase()) ?? new Map()).set(p.name, code))
  for (const [email, who] of owners) if (who.size > 1) issues.push({ code: 'shared-email', branch: [...who.values()][0], detail: email })

  return { ok: true, info, staff, issues }
}
