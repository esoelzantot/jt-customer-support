export type RegionKey = 'cairo' | 'east' | 'south' | 'project' | 'hub'

/** Where a branch is and when it opens. Ships with the site. */
export type BranchInfo = {
  /** As written in the sheet: "AS-Kom ombo BR". Joins the public info to the staff list. */
  code: string
  region: RegionKey | string
  address: string
  map: string
  /** Minutes from midnight, close may be 1440. null = not in the sheet, or see `hoursText`. */
  hours: [open: number, close: number] | null
  /** Working hours we couldn't read, exactly as written. */
  hoursText?: string
  /** Fields that look wrong in the sheet and shouldn't be passed to a customer unchecked. */
  check?: ('address' | 'map')[]
  /** Changed by hand in the dashboard, so it may differ from the uploaded sheet. */
  edited?: true
}

export type Person = { role: 'manager' | 'supervisor' | string; name: string; id: string; phones: string[]; email: string }
/** Staff contacts by branch code. Shown on the page, but only ever stored in Firestore: this repository is public. */
export type StaffByBranch = Record<string, Person[]>
