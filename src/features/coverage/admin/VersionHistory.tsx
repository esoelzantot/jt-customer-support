import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { listVersions, type CoverageVersion, type LivePointer } from '../coverageData.ts'

const formatDate = (v: CoverageVersion) =>
  v.createdAt ? new Intl.DateTimeFormat('ar-EG-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo' }).format(v.createdAt.toDate()) : ''

export function VersionHistory({ live, onRestore }: { live: LivePointer; onRestore: (v: CoverageVersion) => void }) {
  const { t } = useTranslation()
  const [versions, setVersions] = useState<CoverageVersion[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    listVersions().then(
      (v) => alive && setVersions(v),
      () => alive && setFailed(true),
    )
    return () => {
      alive = false
    }
  }, [live.versionId, live.revision])

  return (
    <section aria-labelledby="history-title">
      <h2 id="history-title" className="text-xl font-extrabold">{t('admin.coverage.history.title')}</h2>
      <p className="mt-1 text-ink-500">{t('admin.coverage.history.hint')}</p>
      {failed && <p role="alert" className="mt-3 font-semibold text-brand-700">{t('admin.errors.load')}</p>}
      <ul className="mt-4 divide-y divide-line overflow-hidden rounded-3xl bg-white ring-1 ring-line">
        {versions?.map((v) => (
          <li key={v.id} className="flex flex-wrap items-center gap-3 p-4">
            <div className="min-w-0 flex-1">
              <p className="font-extrabold"><bdi>{v.label}</bdi></p>
              <p className="text-sm text-ink-500">{formatDate(v)} · {t('admin.coverage.history.areas', { n: v.rowCount })}{v.sourceFile && <> · <bdi>{v.sourceFile}</bdi></>}</p>
            </div>
            {v.id === live.versionId ? (
              <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-sm font-bold text-emerald-800">{t('admin.coverage.history.live')}</span>
            ) : (
              <button type="button" onClick={() => onRestore(v)} className="rounded-full px-4 py-2 text-sm font-bold text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50">{t('admin.coverage.history.restore')}</button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
