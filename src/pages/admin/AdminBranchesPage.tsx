import { useEffect, useRef, useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { Link, useBlocker } from 'react-router'
import { useTranslation } from 'react-i18next'
import { StoreIcon } from '@/components/icons/GuideIcons'
import { ConfirmDialog } from '@/features/admin/ConfirmDialog'
import { AreaSheet } from '@/features/branches/admin/AreaSheet'
import { BranchDrawer } from '@/features/branches/admin/BranchDrawer'
import { BranchTable } from '@/features/branches/admin/BranchTable'
import { openIssues } from '@/features/branches/branchForm.ts'
import { BranchConflict, changeBranch, publishBranches, useBranches } from '@/features/branches/branchStore.ts'
import { arabicName } from '@/features/branches/names.ts'
import { dropRecord, putRecord, recordOf, type BranchList, type BranchRecord } from '@/features/branches/records.ts'
import { parseBranchSheet, type BranchIssue } from '@/features/branches/sheet.ts'
import { readWorkbook, WorkbookError } from '@/features/coverage/xlsx.ts'

/** An uploaded sheet, edited here until it is published. Lives only in this page. */
type Draft = BranchList & { fileName: string; issues: BranchIssue[] }

export function AdminBranchesPage() {
  const { t } = useTranslation()
  const { info, staff, sourceFile, denied, loading } = useBranches()
  const inputRef = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  /** The record as it was when opened; null = a new branch. */
  const [editing, setEditing] = useState<{ record: BranchRecord | null } | null>(null)
  const [deleting, setDeleting] = useState<BranchRecord | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)

  const list: BranchList | null = draft ?? (staff && { info, staff })

  const unsaved = draft !== null
  useBlocker(({ currentLocation, nextLocation }) => unsaved && currentLocation.pathname !== nextLocation.pathname && !window.confirm(t('admin.branches.leave')))
  useEffect(() => {
    if (!unsaved) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unsaved])

  const read = async (file?: File) => {
    if (inputRef.current) inputRef.current.value = ''
    if (!file || (unsaved && !window.confirm(t('admin.branches.leave')))) return
    setBusy(true)
    setNotice(null)
    try {
      const sheets = (await readWorkbook(file)).filter((s) => !s.hidden).map((s) => parseBranchSheet(s.grid))
      const parsed = sheets.find((p) => p.ok)
      if (parsed?.ok && parsed.info.length) setDraft({ fileName: file.name, info: parsed.info, staff: parsed.staff, issues: parsed.issues })
      else setNotice({ ok: false, text: t('admin.branches.wrongSheet') })
    } catch (e) {
      console.error('[branches]', e)
      setNotice({ ok: false, text: t(`admin.coverage.import.errors.${e instanceof WorkbookError ? e.code : 'broken'}`) })
    }
    setBusy(false)
  }

  const failure = (e: unknown) => {
    console.error('[branches]', e)
    const code = (e as { code?: string }).code
    return t(e instanceof BranchConflict ? 'admin.branches.conflict' : code === 'permission-denied' ? 'admin.coverage.errors.denied' : code === 'unavailable' ? 'admin.coverage.errors.offline' : 'admin.errors.save')
  }

  const publish = async () => {
    if (!draft) return
    setBusy(true)
    try {
      await publishBranches(draft.info, draft.staff, draft.fileName)
      setNotice({ ok: true, text: t('admin.branches.published', { n: draft.info.length }) })
      setDraft(null)
    } catch (e) {
      setNotice({ ok: false, text: failure(e) })
    }
    setBusy(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  /** A draft changes on this page only; the published list changes on the server. Returns what went wrong, if anything. */
  const apply = async (code: string, before: BranchRecord | null, change: (l: BranchList) => BranchList, done: string) => {
    try {
      if (draft) setDraft({ ...draft, ...change(draft) })
      else await changeBranch(code, before, change)
      setNotice({ ok: true, text: done })
      return null
    } catch (e) {
      return failure(e)
    }
  }
  const save = (before: BranchRecord | null) => (record: BranchRecord) =>
    apply(record.info.code, before, (l) => putRecord(l, record), t(draft ? 'admin.branches.savedDraft' : 'admin.branches.saved', { name: arabicName(record.info.code) }))
  const remove = async (record: BranchRecord) => {
    const { code } = record.info
    const problem = await apply(code, record, (l) => dropRecord(l, code), t(draft ? 'admin.branches.deletedDraft' : 'admin.branches.deleted', { name: arabicName(code) }))
    if (problem) setNotice({ ok: false, text: problem })
  }
  const edit = (code: string) => {
    const record = list && recordOf(list, code)
    if (record) setEditing({ record })
  }

  const live: BranchList = { info, staff: staff ?? {} }
  const removed = draft ? info.filter((b) => !draft.info.some((n) => n.code === b.code)) : []
  /** Hand edits on the site that this sheet would undo. */
  const undone = draft
    ? info.filter((b) => {
        const next = recordOf(draft, b.code)
        const plain = (r: BranchRecord | null) => r && JSON.stringify([r.info.address, r.info.map, r.info.hours, r.people])
        return b.edited && next && !next.info.edited && plain(next) !== plain(recordOf(live, b.code))
      })
    : []
  const issues = new Map<BranchIssue['code'], BranchIssue[]>()
  for (const i of draft ? openIssues(draft.issues, draft.info, draft.staff) : []) issues.set(i.code, [...(issues.get(i.code) ?? []), i])
  const names = (l: { code: string }[]) => l.map((b) => arabicName(b.code)).join('، ')

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 text-3xl font-extrabold">
            <StoreIcon className="size-8 text-brand-600" />
            {t('branches.title')}
          </h1>
          <p className="mt-1 max-w-2xl text-ink-500">{t('admin.branches.intro')}</p>
        </div>
        <Link to="/branches" className="rounded-full px-4 py-2.5 font-bold text-ink-700 hover:bg-white">{t('admin.coverage.viewPage')}</Link>
      </header>

      {denied && <p role="alert" className="rounded-2xl bg-brand-50 px-4 py-3 font-semibold text-brand-800">{t('admin.coverage.errors.rules')}</p>}
      {notice && (
        <p role={notice.ok ? 'status' : 'alert'} className={notice.ok ? 'rounded-2xl bg-emerald-50 px-4 py-3 font-semibold text-emerald-900' : 'rounded-2xl bg-brand-50 px-4 py-3 font-semibold text-brand-800'}>
          {notice.text}
        </p>
      )}

      <section className="rounded-3xl bg-white p-6 ring-1 ring-line">
        <p className="mb-4">{loading ? '…' : sourceFile ? <>{t('admin.branches.live')} <bdi className="font-bold">{sourceFile}</bdi></> : t('admin.branches.notPublished')}</p>
        <input ref={inputRef} type="file" accept=".xlsx" className="sr-only" id="branch-sheet" disabled={busy} onChange={(e) => void read(e.target.files?.[0])} />
        <label htmlFor="branch-sheet" className="inline-block cursor-pointer rounded-full bg-brand-600 px-5 py-2.5 font-extrabold text-white shadow-brand hover:bg-brand-700">
          {t('admin.branches.choose')}
        </label>
      </section>

      {draft && (
        <section className="space-y-5 rounded-3xl bg-white p-6 ring-1 ring-line">
          <div>
            <h2 className="text-xl font-extrabold"><bdi>{draft.fileName}</bdi></h2>
            <p className="mt-1 text-ink-500">{t('admin.branches.found', { n: draft.info.length })}</p>
          </div>
          {removed.length > 0 && (
            <p role="alert" className="rounded-2xl bg-brand-50 px-4 py-3 font-semibold text-brand-800">
              {t('admin.branches.removed', { n: removed.length })} {names(removed)}
            </p>
          )}
          {undone.length > 0 && (
            <p role="alert" className="rounded-2xl bg-amber-100 px-4 py-3 font-semibold text-amber-950">
              {t('admin.branches.edited')} {names(undone)}
            </p>
          )}
          {issues.size > 0 && (
            <div>
              <h3 className="font-bold">{t('admin.branches.review')}</h3>
              <dl className="mt-2 divide-y divide-line">
                {[...issues].map(([code, found]) => (
                  <div key={code} className="grid gap-1 py-3 sm:grid-cols-[16rem_1fr]">
                    <dt className="font-semibold">{t(`admin.branches.issues.${code}`)} ({found.length})</dt>
                    <dd className="flex flex-wrap gap-x-4 gap-y-1">
                      {found.map((i, n) => (
                        <button key={n} type="button" onClick={() => edit(i.branch)} className="min-h-6 text-start font-semibold break-words text-brand-700 hover:underline">
                          {arabicName(i.branch)}
                          {i.detail && <> (<bdi>{i.code === 'same-address' ? arabicName(i.detail) : i.detail}</bdi>)</>}
                        </button>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          <p className="text-ink-700">{t('admin.branches.publicNote')}</p>
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => void publish()} className="rounded-full bg-brand-600 px-6 py-2.5 font-extrabold text-white hover:bg-brand-700 disabled:opacity-50">{t('admin.branches.publish')}</button>
            <button type="button" disabled={busy} onClick={() => window.confirm(t('admin.branches.leave')) && setDraft(null)} className="rounded-full px-5 py-2.5 font-bold text-ink-700 hover:bg-cream">{t('admin.cancel')}</button>
          </div>
        </section>
      )}

      <AreaSheet />

      {list && (
        <section aria-labelledby="branches-list">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="branches-list" className="text-xl font-extrabold">{t(draft ? 'admin.branches.draftTitle' : 'admin.branches.liveTitle')}</h2>
              {!draft && <p className="mt-1 text-ink-500">{t('admin.branches.liveHint')}</p>}
            </div>
            <button type="button" onClick={() => setEditing({ record: null })} className="rounded-full bg-white px-5 py-2.5 font-extrabold ring-1 ring-line hover:ring-brand-600">+ {t('admin.branches.add')}</button>
          </div>
          <BranchTable list={list} onEdit={edit} onDelete={(code) => setDeleting(recordOf(list, code))} />
        </section>
      )}

      <AnimatePresence>
        {editing && list && <BranchDrawer key={editing.record?.info.code ?? 'new'} record={editing.record} info={list.info} onSave={save(editing.record)} onClose={() => setEditing(null)} />}
      </AnimatePresence>
      <ConfirmDialog
        open={deleting !== null}
        title={t('admin.confirmDelete.title')}
        body={deleting ? t(draft ? 'admin.branches.deleteDraftBody' : 'admin.branches.deleteBody', { name: arabicName(deleting.info.code) }) : ''}
        confirmLabel={t('admin.delete')}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          const target = deleting
          setDeleting(null)
          if (target) void remove(target)
        }}
      />
    </div>
  )
}
