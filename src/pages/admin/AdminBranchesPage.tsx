import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { StoreIcon } from '@/components/icons/GuideIcons'
import { publishBranches, useBranches } from '@/features/branches/branchStore.ts'
import { arabicName } from '@/features/branches/names.ts'
import { parseBranchSheet, type BranchIssue, type ParsedBranches } from '@/features/branches/sheet.ts'
import { readWorkbook, WorkbookError } from '@/features/coverage/xlsx.ts'

type Ready = { fileName: string; parsed: Extract<ParsedBranches, { ok: true }> }

export function AdminBranchesPage() {
  const { t } = useTranslation()
  const { info, sourceFile, denied, loading } = useBranches()
  const inputRef = useRef<HTMLInputElement>(null)
  const [ready, setReady] = useState<Ready | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)

  const read = async (file?: File) => {
    if (!file) return
    setBusy(true)
    setNotice(null)
    setReady(null)
    try {
      const sheets = (await readWorkbook(file)).filter((s) => !s.hidden).map((s) => parseBranchSheet(s.grid))
      const parsed = sheets.find((p) => p.ok)
      if (parsed?.ok && parsed.info.length) setReady({ fileName: file.name, parsed })
      else setNotice({ ok: false, text: t('admin.branches.wrongSheet') })
    } catch (e) {
      console.error('[branches]', e)
      setNotice({ ok: false, text: t(`admin.coverage.import.errors.${e instanceof WorkbookError ? e.code : 'broken'}`) })
    }
    setBusy(false)
    if (inputRef.current) inputRef.current.value = ''
  }

  const publish = async () => {
    if (!ready) return
    setBusy(true)
    try {
      await publishBranches(ready.parsed.info, ready.parsed.staff, ready.fileName)
      setNotice({ ok: true, text: t('admin.branches.published', { n: ready.parsed.info.length }) })
      setReady(null)
    } catch (e) {
      console.error('[branches]', e)
      const code = (e as { code?: string }).code
      setNotice({ ok: false, text: t(code === 'permission-denied' ? 'admin.coverage.errors.denied' : code === 'unavailable' ? 'admin.coverage.errors.offline' : 'admin.errors.save') })
    }
    setBusy(false)
  }

  const removed = ready ? info.filter((b) => !ready.parsed.info.some((n) => n.code === b.code)) : []
  const issues = new Map<BranchIssue['code'], BranchIssue[]>()
  for (const i of ready?.parsed.issues ?? []) issues.set(i.code, [...(issues.get(i.code) ?? []), i])

  return (
    <div className="mx-auto max-w-5xl space-y-6">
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

      {ready && (
        <section className="space-y-5 rounded-3xl bg-white p-6 ring-1 ring-line">
          <div>
            <h2 className="text-xl font-extrabold"><bdi>{ready.fileName}</bdi></h2>
            <p className="mt-1 text-ink-500">{t('admin.branches.found', { n: ready.parsed.info.length })}</p>
          </div>
          {removed.length > 0 && (
            <p role="alert" className="rounded-2xl bg-brand-50 px-4 py-3 font-semibold text-brand-800">
              {t('admin.branches.removed', { n: removed.length })} {removed.map((b) => arabicName(b.code)).join('، ')}
            </p>
          )}
          {issues.size > 0 && (
            <div>
              <h3 className="font-bold">{t('admin.branches.review')}</h3>
              <dl className="mt-2 divide-y divide-line">
                {[...issues].map(([code, list]) => (
                  <div key={code} className="grid gap-1 py-3 sm:grid-cols-[16rem_1fr]">
                    <dt className="font-semibold">{t(`admin.branches.issues.${code}`)} ({list.length})</dt>
                    <dd className="text-ink-700">
                      {list.map((i) => arabicName(i.branch) + (i.detail ? ` (\u2068${i.code === 'same-address' ? arabicName(i.detail) : i.detail}\u2069)` : '')).join('، ')}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          <p className="text-ink-700">{t('admin.branches.publicNote')}</p>
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => void publish()} className="rounded-full bg-brand-600 px-6 py-2.5 font-extrabold text-white hover:bg-brand-700 disabled:opacity-50">{t('admin.branches.publish')}</button>
            <button type="button" disabled={busy} onClick={() => setReady(null)} className="rounded-full px-5 py-2.5 font-bold text-ink-700 hover:bg-cream">{t('admin.cancel')}</button>
          </div>
        </section>
      )}
    </div>
  )
}
