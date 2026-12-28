import { normalize } from '../coverage/text.ts'
import { arabicName, isNamed } from './names.ts'
import type { BranchRecord } from './records.ts'
import { isDoubtfulMap, isEmail, mapLink, type BranchIssue, type BranchIssueCode } from './sheet.ts'
import type { BranchInfo, Person, StaffByBranch } from './types.ts'

export type PersonForm = { role: string; name: string; id: string; phones: string; email: string }
export type BranchForm = {
  code: string
  region: string
  address: string
  map: string
  /** "HH:MM"; closing at midnight is "00:00". */
  open: string
  close: string
  people: PersonForm[]
  /** Doubts from the sheet the admin has checked and found fine. */
  confirmed: ('address' | 'map')[]
}
export type FormProblem = 'code' | 'twin' | 'map' | 'hours' | `role${number}` | `name${number}` | `phones${number}` | `email${number}`

const DAY = 24 * 60
export const isUnit = (b: { region: string }) => b.region === 'project' || b.region === 'hub'

const time = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const minutes = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5))
const westernDigits = (s: string) => s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
const tidy = (s: string) => s.replace(/\s+/g, ' ').trim()
const phoneList = (s: string) =>
  westernDigits(s)
    .split(/[,،/\n]|\s-\s/)
    .map((p) => p.replace(/[\s-]/g, ''))
    .filter(Boolean)
const isBlank = (p: PersonForm) => ![p.name, p.id, p.phones, p.email].some((v) => v.trim())
const blank = (role: string): PersonForm => ({ role, name: '', id: '', phones: '', email: '' })

export function toBranchForm(record: BranchRecord | null): BranchForm {
  if (!record) return { code: '', region: 'cairo', address: '', map: '', open: '', close: '', people: [blank('manager'), blank('supervisor')], confirmed: [] }
  const { info, people } = record
  const forms = people.map((p) => ({ ...p, phones: p.phones.join(' - ') }))
  return {
    code: info.code,
    region: info.region,
    address: info.address,
    map: info.map,
    open: info.hours ? time(info.hours[0]) : '',
    close: info.hours ? time(info.hours[1]) : '',
    people: isUnit(info) ? forms : ['manager', 'supervisor'].map((role) => forms.find((p) => p.role === role) ?? blank(role)),
    confirmed: [],
  }
}

export const newPerson = () => blank('')

function hoursOf(f: BranchForm): [number, number] | null {
  if (!f.open || !f.close) return null
  const open = minutes(f.open)
  const close = minutes(f.close) || DAY
  return close > open ? [open, close] : null
}

const loose = (s: string) => normalize(s).replace(/[^\p{L}\p{N}]/gu, '')
/** "فرع المعادي" → "المعادي": the page adds the word itself. */
const newCode = (s: string) => tidy(s).replace(/^فرع\s+/, '')

/** `others` = every other branch already in the list; only a new branch can clash with one. */
export function branchProblems(f: BranchForm, others: BranchInfo[], isNew: boolean): Set<FormProblem> {
  const bad = new Set<FormProblem>()
  if (isNew) {
    const code = loose(newCode(f.code))
    if (!code) bad.add('code')
    else if (others.some((b) => loose(b.code) === code || loose(arabicName(b.code)) === code)) bad.add('twin')
  }
  if (f.map.trim() && !mapLink(f.map)) bad.add('map')
  if ((f.open || f.close) && !hoursOf(f)) bad.add('hours')
  f.people.forEach((p, i) => {
    if (isBlank(p)) return
    if (!p.role.trim()) bad.add(`role${i}`)
    if (!p.name.trim()) bad.add(`name${i}`)
    if (phoneList(p.phones).some((n) => !/^\+?\d{8,15}$/.test(n))) bad.add(`phones${i}`)
    if (p.email.trim() && !isEmail(p.email.trim())) bad.add(`email${i}`)
  })
  return bad
}

/** Call only when `branchProblems` found nothing. */
export function fromBranchForm(f: BranchForm, before: BranchRecord | null): BranchRecord {
  const old = before?.info
  const address = tidy(f.address)
  const map = mapLink(f.map)
  const hours = hoursOf(f)
  const check: ('address' | 'map')[] = []
  if (old?.check?.includes('address') && address === old.address && !f.confirmed.includes('address')) check.push('address')
  if (isDoubtfulMap(map) && !f.confirmed.includes('map') && (map !== old?.map || old.check?.includes('map'))) check.push('map')
  return {
    info: {
      code: old?.code ?? newCode(f.code),
      region: old?.region ?? f.region,
      address,
      map,
      hours,
      ...(!hours && old?.hoursText && { hoursText: old.hoursText }),
      ...(check.length && { check }),
      edited: true,
    },
    people: f.people.filter((p) => !isBlank(p)).map((p) => ({ role: tidy(p.role), name: tidy(p.name), id: westernDigits(tidy(p.id)), phones: phoneList(p.phones), email: p.email.trim() })),
  }
}

/** What is missing or doubtful in a record as it stands now. */
export function gapsOf(b: BranchInfo, people: Person[]): BranchIssueCode[] {
  const gaps: BranchIssueCode[] = []
  if (!isUnit(b)) {
    if (!people.some((p) => p.role === 'manager')) gaps.push('no-manager')
    if (!people.some((p) => p.role === 'supervisor')) gaps.push('no-supervisor')
  }
  if (!b.address) gaps.push('no-address')
  if (!b.hours) gaps.push(b.hoursText ? 'bad-hours' : 'no-hours')
  if (!b.map) gaps.push('bad-map')
  if (b.check?.includes('map')) gaps.push('map-no-pin')
  if (b.check?.includes('address')) gaps.push('same-address')
  return gaps
}

/** Sheet notes that still hold after the admin's edits: an edited branch keeps only what is still wrong with it. */
export function openIssues(issues: BranchIssue[], info: BranchInfo[], staff: StaffByBranch) {
  return issues.filter((i) => {
    const b = info.find((x) => x.code === i.branch)
    if (!b) return false
    if (!b.edited) return true
    return i.code === 'new-branch' ? !isNamed(b.code) : gapsOf(b, staff[b.code] ?? []).includes(i.code)
  })
}
