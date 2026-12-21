import { useSyncExternalStore } from 'react'
import { onSnapshot } from 'firebase/firestore'
import { createCoverageIndex, type CoverageIndex } from './areaSearch.ts'
import { loadRows, pointerRef, type LivePointer } from './coverageData.ts'
import type { RemoteAreaRow } from './types.ts'

export type CoverageState =
  | { status: 'loading' }
  | {
      status: 'ready'
      index: CoverageIndex
      rows: RemoteAreaRow[]
      label: string
      /** null = the copy that ships with the site; nothing has been published yet (or it couldn't be read). */
      live: LivePointer | null
      /** We couldn't confirm this is the latest list. */
      unconfirmed: boolean
      /** Firestore refused the read: the new security rules aren't deployed. */
      denied: boolean
    }

const PATIENCE = 6000

let state: CoverageState = { status: 'loading' }
let stop: (() => void) | null = null
let timer: ReturnType<typeof setTimeout> | undefined
/** Only the latest snapshot may write the state. */
let turn = 0
const listeners = new Set<() => void>()

function set(next: CoverageState) {
  state = next
  listeners.forEach((l) => l())
}

async function loadShippedCopy(flags: { unconfirmed: boolean; denied: boolean }, mine: number) {
  const { REMOTE_AREAS, SHEET_VERSION } = await import('./remoteAreas.ts')
  if (mine !== turn) return
  if (state.status === 'ready' && !state.live) return set({ ...state, ...flags })
  set({ status: 'ready', index: createCoverageIndex(REMOTE_AREAS), rows: REMOTE_AREAS, label: SHEET_VERSION, live: null, ...flags })
}

/** Nobody answered in time: work with what we have and say so. */
function giveUpWaiting() {
  if (state.status === 'ready') set({ ...state, unconfirmed: true })
  else void loadShippedCopy({ unconfirmed: true, denied: false }, turn)
}

async function onPointer(p: LivePointer, confirmed: boolean) {
  const mine = ++turn
  if (state.status === 'ready' && state.live?.versionId === p.versionId && state.live.revision === p.revision) {
    if (confirmed && state.unconfirmed) set({ ...state, unconfirmed: false })
    return
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const rows = await loadRows(p)
      if (mine !== turn) return
      return set({ status: 'ready', index: createCoverageIndex(rows), rows, label: p.label, live: p, unconfirmed: false, denied: false })
    } catch (e) {
      if (mine !== turn) return
      if (attempt === 3) console.error('[coverage] could not load the published list', e)
      else await new Promise((r) => setTimeout(r, 400 * 2 ** attempt))
    }
  }
  if (mine === turn) giveUpWaiting()
}

function start() {
  timer = setTimeout(giveUpWaiting, PATIENCE)
  stop = onSnapshot(
    pointerRef,
    { includeMetadataChanges: true },
    (snap) => {
      const confirmed = !snap.metadata.fromCache
      clearTimeout(timer)
      if (!confirmed) timer = setTimeout(giveUpWaiting, PATIENCE)
      if (snap.exists()) void onPointer(snap.data({ serverTimestamps: 'estimate' }) as LivePointer, confirmed)
      else if (confirmed) void loadShippedCopy({ unconfirmed: false, denied: false }, ++turn)
    },
    (e) => {
      // The listener is dead after an error; the next page that needs it starts a new one.
      clearTimeout(timer)
      stop = null
      if (state.status === 'ready' && state.live) set({ ...state, unconfirmed: true })
      else {
        // Rules not deployed yet means nothing can have been published: the shipped list is the right one.
        const denied = e.code === 'permission-denied'
        void loadShippedCopy({ unconfirmed: !denied, denied }, ++turn)
      }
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

/** For code that can't call the hook because the store is loaded on demand. Calls back now and on every change. */
export function watchCoverage(onChange: (s: CoverageState) => void) {
  const unsubscribe = subscribe(() => onChange(state))
  onChange(state)
  return unsubscribe
}

/** The live coverage list, shared by the public page, Ctrl+K and the dashboard. */
export const useCoverage = () => useSyncExternalStore(subscribe, () => state)
