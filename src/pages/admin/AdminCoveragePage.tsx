import { useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { MapPinIcon } from '@/components/icons/GuideIcons'
import { Spinner } from '@/components/ui/Spinner'
import { ConfirmDialog } from '@/features/admin/ConfirmDialog'
import { AreaDrawer } from '@/features/coverage/admin/AreaDrawer'
import { AreaTable } from '@/features/coverage/admin/AreaTable'
import { SheetImport } from '@/features/coverage/admin/SheetImport'
import { VersionHistory } from '@/features/coverage/admin/VersionHistory'
import type { AreaInfo } from '@/features/coverage/areaSearch.ts'
import { CoverageConflict, changeRows, publishRows, restoreVersion, type CoverageVersion } from '@/features/coverage/coverageData.ts'
import { useCoverage } from '@/features/coverage/coverageStore.ts'
import type { RemoteAreaRow } from '@/features/coverage/types.ts'

const sameRow = (a: RemoteAreaRow, b: RemoteAreaRow) => a.row === b.row && a.area === b.area && a.branch === b.branch && a.pickup === b.pickup && a.days.join() === b.days.join()

export function AdminCoveragePage() {
  const { t } = useTranslation()
  const coverage = useCoverage()
  const [importing, setImporting] = useState(false)
  const [editing, setEditing] = useState<AreaInfo | 'new' | null>(null)
  const [deleting, setDeleting] = useState<AreaInfo | null>(null)
  const [restoring, setRestoring] = useState<CoverageVersion | null>(null)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)

  if (coverage.status === 'loading') return <Spinner />
  const { index, rows, live, label, denied, unconfirmed } = coverage
  const base = live && { versionId: live.versionId, revision: live.revision }

  /** Stands in for the live version until something is published. */
  const shipped = { rows, info: { label, sourceFile: '' } }

  /** Runs a write; returns the message to show if it failed. */
  const attempt = async (write: () => Promise<unknown>, done: string) => {
    setNotice(null)
    try {
      await write()
      setNotice({ ok: true, text: done })
      return null
    } catch (e) {
      console.error('[coverage]', e)
      const code = (e as { code?: string }).code
      return t(e instanceof CoverageConflict ? 'admin.coverage.errors.conflict' : code === 'permission-denied' ? 'admin.coverage.errors.denied' : code === 'unavailable' ? 'admin.coverage.errors.offline' : 'admin.errors.save')
    }
  }
  const change = (fn: (rows: RemoteAreaRow[]) => RemoteAreaRow[], done: string) => attempt(() => changeRows(fn, base, shipped), done)

  const save = (target: AreaInfo | 'new') => (input: Omit<RemoteAreaRow, 'row' | 'manual'>) =>
    change(
      (list) => {
        if (target === 'new') return [...list, { ...input, row: Math.max(0, ...list.map((r) => r.row)) + 1, manual: 'added' }]
        if (!list.some((r) => sameRow(r, target))) throw new CoverageConflict()
        return list.map((r) => (r.row === target.row ? { ...input, row: r.row, manual: r.manual ?? 'edited' } : r))
      },
      t('admin.coverage.saved', { name: input.area }),
    )

  const run = async (result: Promise<string | null>) => {
    const failure = await result
    if (failure) setNotice({ ok: false, text: failure })
    return !failure
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 text-3xl font-extrabold">
            <MapPinIcon className="size-8 text-brand-600" />
            {t('coverage.title')}
          </h1>
          <p className="mt-1 text-ink-500">{t('admin.coverage.intro')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/coverage" className="rounded-full px-4 py-2.5 font-bold text-ink-700 hover:bg-white">{t('admin.coverage.viewPage')}</Link>
          <button type="button" onClick={() => setEditing('new')} className="rounded-full bg-white px-5 py-2.5 font-extrabold ring-1 ring-line hover:ring-brand-600">+ {t('admin.coverage.add')}</button>
          {!importing && (
            <button type="button" onClick={() => setImporting(true)} className="rounded-full bg-brand-600 px-5 py-2.5 font-extrabold text-white shadow-brand hover:bg-brand-700">
              {t('admin.coverage.upload')}
            </button>
          )}
        </div>
      </header>

      {denied ? (
        <p role="alert" className="rounded-2xl bg-brand-50 px-4 py-3 font-semibold text-brand-800">{t('admin.coverage.errors.rules')}</p>
      ) : unconfirmed ? (
        <p role="alert" className="rounded-2xl bg-amber-100 px-4 py-3 font-semibold text-amber-950">{t('coverage.unconfirmed')}</p>
      ) : null}
      {notice && (
        <p role={notice.ok ? 'status' : 'alert'} className={notice.ok ? 'rounded-2xl bg-emerald-50 px-4 py-3 font-semibold text-emerald-900' : 'rounded-2xl bg-brand-50 px-4 py-3 font-semibold text-brand-800'}>
          {notice.text}
        </p>
      )}

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          [t('admin.coverage.stats.version'), label],
          [t('admin.coverage.stats.total'), index.areas.length],
          [t('coverage.stats.limited'), index.areas.filter((a) => a.mode === 'limited').length],
          [t('admin.coverage.stats.manual'), index.areas.filter((a) => a.manual).length],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl bg-white p-4 ring-1 ring-line">
            <dd className="truncate text-xl font-extrabold" title={String(v)}><bdi>{v}</bdi></dd>
            <dt className="text-sm text-ink-500">{k}</dt>
          </div>
        ))}
      </dl>
      {!live && !denied && <p className="rounded-2xl bg-white px-4 py-3 text-ink-700 ring-1 ring-line">{t('admin.coverage.shipped')}</p>}

      {importing && (
        <SheetImport
          current={rows}
          onClose={() => setImporting(false)}
          onPublish={async (next, info) => {
            const ok = await run(attempt(() => publishRows(next, info, base, shipped), t('admin.coverage.published', { n: next.length })))
            if (ok) setImporting(false)
            window.scrollTo({ top: 0, behavior: 'smooth' })
            return ok
          }}
        />
      )}

      <section aria-labelledby="list-title">
        <h2 id="list-title" className="mb-4 text-xl font-extrabold">{t('admin.coverage.listTitle')}</h2>
        <AreaTable index={index} onEdit={setEditing} onDelete={setDeleting} />
      </section>

      {live && <VersionHistory live={live} onRestore={setRestoring} />}

      <AnimatePresence>
        {editing && <AreaDrawer key={editing === 'new' ? 'new' : editing.row} row={editing === 'new' ? null : editing} areas={index.areas} onSave={save(editing)} onClose={() => setEditing(null)} />}
      </AnimatePresence>
      <ConfirmDialog
        open={deleting !== null}
        title={t('admin.confirmDelete.title')}
        body={t('admin.coverage.deleteBody', { name: deleting?.area ?? '' })}
        confirmLabel={t('admin.delete')}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          const target = deleting
          setDeleting(null)
          if (!target) return
          void run(
            change((list) => {
              if (!list.some((r) => sameRow(r, target))) throw new CoverageConflict()
              if (list.length === 1) throw new Error('refusing to leave the list empty')
              return list.filter((r) => r.row !== target.row)
            }, t('admin.coverage.deleted', { name: target.area })),
          )
        }}
      />
      <ConfirmDialog
        open={restoring !== null}
        title={t('admin.coverage.history.confirmTitle')}
        body={t('admin.coverage.history.confirmBody', { label: restoring?.label ?? '', n: restoring?.rowCount ?? 0 })}
        confirmLabel={t('admin.coverage.history.restore')}
        onCancel={() => setRestoring(null)}
        onConfirm={() => {
          const v = restoring
          setRestoring(null)
          if (v) void run(attempt(() => restoreVersion(v.id, base), t('admin.coverage.history.restored', { label: v.label })))
        }}
      />
    </div>
  )
}
