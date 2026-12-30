import { useSyncExternalStore } from 'react'
import { doc, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { SHIPPED_BRANCHES } from './shipped.ts'
import { recordOf, type BranchList, type BranchRecord } from './records.ts'
import type { AreaGroup, BranchInfo, StaffByBranch } from './types.ts'

/** The whole published sheet is one document, so a visit costs one read. */
const ref = doc(db, 'branches', 'current')

export type BranchData = {
  info: BranchInfo[]
  /** null = no sheet published yet, or it couldn't be read. */
  staff: StaffByBranch | null
  sourceFile: string | null
  /** Which areas each branch serves; null = that sheet isn't published yet. */
  areas: AreaGroup[] | null
  areasFile: string | null
  /** Still waiting for Firestore; the shipped addresses are already usable. */
  loading: boolean
  /** Firestore refused the read: the new security rules aren't deployed. */
  denied: boolean
}

let state: BranchData = { info: SHIPPED_BRANCHES, staff: null, sourceFile: null, areas: null, areasFile: null, loading: true, denied: false }
let stop: (() => void) | null = null
const listeners = new Set<() => void>()

function set(next: Partial<BranchData>) {
  state = { ...state, ...next }
  listeners.forEach((l) => l())
}

function start() {
  // Don't leave "loading" on screen for someone who is offline.
  const patience = setTimeout(() => set({ loading: false }), 6000)
  stop = onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists() && snap.metadata.fromCache) return
      clearTimeout(patience)
      const d = snap.data()
      try {
        set(d ? { info: JSON.parse(d.info), staff: JSON.parse(d.staff), sourceFile: d.sourceFile, areas: d.areas ? JSON.parse(d.areas) : null, areasFile: d.areasFile ?? null, loading: false, denied: false } : { loading: false, denied: false })
      } catch (e) {
        console.error('[branches] the published sheet is unreadable', e)
        set({ loading: false })
      }
    },
    (e) => {
      // The listener is dead after an error; the next page that needs it starts a new one.
      clearTimeout(patience)
      stop = null
      console.error('[branches]', e)
      set({ loading: false, denied: e.code === 'permission-denied' })
    },
  )
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (!stop) start()
  return () => {
    listeners.delete(listener)
  }
}

export const useBranches = () => useSyncExternalStore(subscribe, () => state)

/** A transaction, so it fails when offline instead of queueing silently. Merged, so the published areas stay. */
export const publishBranches = (info: BranchInfo[], staff: StaffByBranch, sourceFile: string) =>
  runTransaction(db, async (tx) => {
    tx.set(ref, { info: JSON.stringify(info), staff: JSON.stringify(staff), sourceFile, count: info.length, updatedAt: serverTimestamp() }, { merge: true })
  })

/** Areas live in the same document as the branches: no extra read, and the security rules already cover it. */
export const publishAreas = (areas: AreaGroup[], areasFile: string) =>
  runTransaction(db, async (tx) => {
    tx.update(ref, { areas: JSON.stringify(areas), areasFile, updatedAt: serverTimestamp() })
  })

/** The branch changed or disappeared since the admin opened it. */
export class BranchConflict extends Error {}

/**
 * Changes one branch in the published list and leaves the rest as they are on the server.
 * `before` is what the admin was looking at; null = a new branch.
 */
export const changeBranch = (code: string, before: BranchRecord | null, change: (list: BranchList) => BranchList) =>
  runTransaction(db, async (tx) => {
    const d = (await tx.get(ref)).data()
    if (!d) throw new BranchConflict()
    const list: BranchList = { info: JSON.parse(d.info), staff: JSON.parse(d.staff) }
    if (JSON.stringify(recordOf(list, code)) !== JSON.stringify(before)) throw new BranchConflict()
    const next = change(list)
    tx.update(ref, { info: JSON.stringify(next.info), staff: JSON.stringify(next.staff), count: next.info.length, updatedAt: serverTimestamp() })
  })
