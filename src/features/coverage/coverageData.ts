import {
  collection,
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  type Transaction,
} from 'firebase/firestore'
import { db } from '@/lib/firebase'
import type { RemoteAreaRow } from './types.ts'

/*
 * coverage/current                     which version is live (the only document visitors listen to)
 * coverageVersions/{id}                one published sheet: label, file name, counts
 * coverageVersions/{id}/chunks/{n}     its rows as JSON, so the whole list costs 1–2 reads instead of 800
 *
 * Every chunk carries the version's `revision`; readers only accept a complete set of the same revision.
 */

export type LivePointer = { versionId: string; revision: number; label: string; rowCount: number; chunkCount: number; updatedAt?: Timestamp }
export type CoverageVersion = LivePointer & { id: string; sourceFile: string; createdAt?: Timestamp }
export type VersionInfo = { label: string; sourceFile: string }

/** What the admin was looking at. Writes are refused if somebody published or edited since. */
export type Base = { versionId: string; revision: number } | null

export class CoverageConflict extends Error {}

const CHUNK_CHARS = 200_000
export const pointerRef = doc(db, 'coverage', 'current')
const versionRef = (id: string) => doc(db, 'coverageVersions', id)
const chunkRef = (id: string, n: number) => doc(db, 'coverageVersions', id, 'chunks', String(n))

function toChunks(rows: RemoteAreaRow[]) {
  const chunks: string[] = []
  let part: string[] = []
  let size = 0
  for (const r of rows) {
    const s = JSON.stringify(r)
    if (size + s.length > CHUNK_CHARS && part.length) {
      chunks.push(`[${part.join(',')}]`)
      part = []
      size = 0
    }
    part.push(s)
    size += s.length + 1
  }
  chunks.push(`[${part.join(',')}]`)
  return chunks
}

/** Rows of a version. Throws if the set is incomplete or from different revisions. */
export async function loadRows(p: Pick<LivePointer, 'versionId' | 'revision' | 'rowCount' | 'chunkCount'>): Promise<RemoteAreaRow[]> {
  const parts = await Promise.all(
    Array.from({ length: p.chunkCount }, async (_, n) => {
      const ref = chunkRef(p.versionId, n)
      const cached = await getDocFromCache(ref).catch(() => null)
      const snap = cached?.data()?.revision === p.revision ? cached : await getDoc(ref)
      if (snap.data()?.revision !== p.revision) throw new Error(`coverage chunk ${n} is not revision ${p.revision}`)
      return JSON.parse(snap.data()!.rows as string) as RemoteAreaRow[]
    }),
  )
  const rows = parts.flat()
  if (rows.length !== p.rowCount) throw new Error(`coverage has ${rows.length} rows, expected ${p.rowCount}`)
  return rows
}

/* ---------- Admin writes (transactions: they fail offline instead of queueing silently) ---------- */

async function checkBase(tx: Transaction, base: Base) {
  const snap = await tx.get(pointerRef)
  const live = snap.exists() ? (snap.data() as LivePointer) : null
  if ((live?.versionId ?? null) !== (base?.versionId ?? null) || (live?.revision ?? null) !== (base?.revision ?? null)) throw new CoverageConflict()
  return live
}

function writeVersion(tx: Transaction, id: string, revision: number, rows: RemoteAreaRow[], info: VersionInfo, previousChunks: number | null, archiveOnly = false) {
  const chunks = toChunks(rows)
  const counts = { versionId: id, revision, label: info.label, rowCount: rows.length, chunkCount: chunks.length, updatedAt: serverTimestamp() }
  chunks.forEach((json, n) => tx.set(chunkRef(id, n), { revision, rows: json }))
  for (let n = chunks.length; n < (previousChunks ?? 0); n++) tx.delete(chunkRef(id, n))
  if (previousChunks === null) tx.set(versionRef(id), { ...counts, sourceFile: info.sourceFile, createdAt: archiveOnly ? Timestamp.fromMillis(Date.now() - 60_000) : serverTimestamp() })
  else tx.update(versionRef(id), counts)
  if (!archiveOnly) tx.set(pointerRef, counts)
}

/**
 * Make a whole new list live. The previous version stays in the history; on the first publish that is
 * `current`, the list that shipped with the site.
 */
export function publishRows(rows: RemoteAreaRow[], info: VersionInfo, base: Base, current: { rows: RemoteAreaRow[]; info: VersionInfo }) {
  const id = doc(collection(db, 'coverageVersions')).id
  const shippedId = doc(collection(db, 'coverageVersions')).id
  return runTransaction(db, async (tx) => {
    const live = await checkBase(tx, base)
    if (!live) writeVersion(tx, shippedId, 1, current.rows, current.info, null, true)
    writeVersion(tx, id, 1, rows, info, null)
  })
}

/** Apply a manual change to the live list. `current` is used only when nothing has been published yet. */
export function changeRows(change: (rows: RemoteAreaRow[]) => RemoteAreaRow[], base: Base, current: { rows: RemoteAreaRow[]; info: VersionInfo }) {
  const newId = doc(collection(db, 'coverageVersions')).id
  return runTransaction(db, async (tx) => {
    const live = await checkBase(tx, base)
    if (!live) return writeVersion(tx, newId, 1, change(current.rows), current.info, null)
    const snaps = await Promise.all(Array.from({ length: live.chunkCount }, (_, n) => tx.get(chunkRef(live.versionId, n))))
    if (snaps.some((s) => s.data()?.revision !== live.revision)) throw new CoverageConflict()
    const rows = snaps.flatMap((s) => JSON.parse(s.data()!.rows as string) as RemoteAreaRow[])
    writeVersion(tx, live.versionId, live.revision + 1, change(rows), { label: live.label, sourceFile: '' }, live.chunkCount)
  })
}

export async function listVersions(): Promise<CoverageVersion[]> {
  const snap = await getDocs(query(collection(db, 'coverageVersions'), orderBy('createdAt', 'desc'), limit(20)))
  return snap.docs.map((d) => ({ ...(d.data() as Omit<CoverageVersion, 'id'>), id: d.id }))
}

export function restoreVersion(id: string, base: Base) {
  return runTransaction(db, async (tx) => {
    await checkBase(tx, base)
    const v = (await tx.get(versionRef(id))).data() as CoverageVersion | undefined
    if (!v) throw new CoverageConflict()
    tx.set(pointerRef, { versionId: id, revision: v.revision, label: v.label, rowCount: v.rowCount, chunkCount: v.chunkCount, updatedAt: serverTimestamp() })
  })
}
