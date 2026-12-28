import type { BranchInfo, Person, StaffByBranch } from './types.ts'

export type BranchRecord = { info: BranchInfo; people: Person[] }
export type BranchList = { info: BranchInfo[]; staff: StaffByBranch }

/** Puts a record in the list, in place when it was there already. */
export function putRecord({ info, staff }: BranchList, record: BranchRecord): BranchList {
  const { code } = record.info
  const rest = Object.fromEntries(Object.entries(staff).filter(([c]) => c !== code))
  return {
    info: info.some((b) => b.code === code) ? info.map((b) => (b.code === code ? record.info : b)) : [...info, record.info],
    staff: record.people.length ? { ...rest, [code]: record.people } : rest,
  }
}
export const dropRecord = ({ info, staff }: BranchList, code: string): BranchList => ({
  info: info.filter((b) => b.code !== code),
  staff: Object.fromEntries(Object.entries(staff).filter(([c]) => c !== code)),
})
export const recordOf = ({ info, staff }: BranchList, code: string): BranchRecord | null => {
  const b = info.find((x) => x.code === code)
  return b ? { info: b, people: staff[code] ?? [] } : null
}
