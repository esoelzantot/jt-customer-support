import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { readWorkbook, WorkbookError } from '../../coverage/xlsx.ts'
import { parseAreaSheet, type AreaIssue, type AreaIssueCode, type ParsedAreas } from '../areas.ts'
import { publishAreas, useBranches } from '../branchStore.ts'
import { arabicName } from '../names.ts'

type Draft = Extract<ParsedAreas, { ok: true }> & { fileName: string }
const ORDER: AreaIssueCode[] = ['two-branches', 'unknown-branch', 'no-areas', 'shared-code', 'incomplete', 'internal', 'duplicate']

/** Uploading the sheet that says which branch serves which area. Read here, checked, then published whole. */
export function AreaSheet() {
  const { t } = useTranslation()
  const { info, sourceFile, areasFile, loading } = useBranches()
  const inputRef = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)

  const read = async (file?: File) => {
    if (inputRef.current) inputRef.current.value = ''
    if (!file) return
    setBusy(true)
    setNotice(null)
    setDraft(null)
    try {
      const sheets = (await readWorkbook(file)).filter((s) => !s.hidden).map((s) => parseAreaSheet(s.grid, info))
      const parsed = sheets.find((p) => p.ok && p.count > 0)
      if (parsed?.ok) setDraft({ ...parsed, fileName: file.name })
      else setNotice({ ok: false, text: t('admin.branches.areas.wrongSheet') })
    } catch (e) {
      console.error('[areas]', e)
      setNotice({ ok: false, text: t(`admin.coverage.import.errors.${e instanceof WorkbookError ? e.code : 'broken'}`) })
    }
    setBusy(false)
  }

  const publish = async () => {
    if (!draft) return
    setBusy(true)
    try {
      await publishAreas(draft.groups, draft.fileName)
      setDraft(null)
      setNotice({ ok: true, text: t('admin.branches.areas.published') })
    } catch (e) {
      console.error('[areas]', e)
      const code = (e as { code?: string }).code
      setNotice({ ok: false, text: t(code === 'permission-denied' ? 'admin.coverage.errors.denied' : code === 'unavailable' ? 'admin.coverage.errors.offline' : 'admin.errors.save') })
    }
    setBusy(false)
  }

  const describe = (i: AreaIssue) => [i.text, i.branches.map(arabicName).join(' / ')].filter(Boolean).join(': ')

  return (
    <section aria-labelledby="area-sheet" className="space-y-5 rounded-3xl bg-white p-6 ring-1 ring-line">
      <div>
        <h2 id="area-sheet" className="text-xl font-extrabold">{t('admin.branches.areas.title')}</h2>
        <p className="mt-1 max-w-2xl text-ink-500">{t('admin.branches.areas.intro')}</p>
      </div>
      {notice && (
        <p role={notice.ok ? 'status' : 'alert'} className={notice.ok ? 'rounded-2xl bg-emerald-50 px-4 py-3 font-semibold text-emerald-900' : 'rounded-2xl bg-brand-50 px-4 py-3 font-semibold text-brand-800'}>
          {notice.text}
        </p>
      )}
      <p>{loading ? '…' : areasFile ? <>{t('admin.branches.areas.live')} <bdi className="font-bold">{areasFile}</bdi></> : t(sourceFile ? 'admin.branches.areas.notPublished' : 'admin.branches.areas.needBranches')}</p>
      {/* The areas join the published branches document, so that one has to exist first. */}
      {sourceFile && !draft && (
        <>
          <input ref={inputRef} type="file" accept=".xlsx" className="peer sr-only" id="area-sheet-file" disabled={busy} onChange={(e) => void read(e.target.files?.[0])} />
          <label htmlFor="area-sheet-file" className="inline-block cursor-pointer rounded-full bg-brand-600 px-5 py-2.5 font-extrabold text-white shadow-brand peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 hover:bg-brand-700">
            {t('admin.branches.areas.choose')}
          </label>
        </>
      )}
      {draft && (
        <>
          <div>
            <h3 className="text-lg font-bold"><bdi>{draft.fileName}</bdi></h3>
            <p className="text-ink-500">{t('admin.branches.areas.found', { n: draft.count.toLocaleString('en'), branches: new Set(draft.groups.map((g) => g.branch)).size })}</p>
          </div>
          {draft.issues.length > 0 && (
            <div>
              <h3 className="font-bold">{t('admin.branches.areas.review')}</h3>
              <p className="text-ink-500">{t('admin.branches.areas.reviewHint')}</p>
              <dl className="mt-2 divide-y divide-line">
                {ORDER.map((code) => {
                  const found = draft.issues.filter((i) => i.code === code)
                  return found.length > 0 && (
                    <div key={code} className="grid gap-1 py-3 sm:grid-cols-[16rem_1fr]">
                      <dt className="font-semibold">{t(`admin.branches.areas.issues.${code}`)} ({found.length})</dt>
                      <dd>
                        <ul className="space-y-1">{found.slice(0, 30).map((i, n) => <li key={n}><bdi>{describe(i)}</bdi></li>)}</ul>
                      </dd>
                    </div>
                  )
                })}
              </dl>
            </div>
          )}
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => void publish()} className="rounded-full bg-brand-600 px-6 py-2.5 font-extrabold text-white hover:bg-brand-700 disabled:opacity-50">{t('admin.branches.areas.publish')}</button>
            <button type="button" disabled={busy} onClick={() => setDraft(null)} className="rounded-full px-5 py-2.5 font-bold text-ink-700 hover:bg-cream">{t('admin.cancel')}</button>
          </div>
        </>
      )}
    </section>
  )
}
