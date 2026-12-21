import { useMemo, useRef, useState, type DragEvent } from 'react'
import { motion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'
import { branchName } from '../branches.ts'
import { diffRows, parseSheet, type IssueCode, type ParsedSheet } from '../sheetParser.ts'
import type { RemoteAreaRow } from '../types.ts'
import { WorkbookError, readWorkbook, type ReadErrorCode, type WorkbookSheet } from '../xlsx.ts'

type Loaded = { fileName: string; sheets: { sheet: WorkbookSheet; parsed: ParsedSheet }[]; picked: number }
type Props = {
  current: RemoteAreaRow[]
  onPublish: (rows: RemoteAreaRow[], info: { label: string; sourceFile: string }) => Promise<boolean>
  onClose: () => void
}

/** A missing line means "served", so losing this share of the list needs an explicit OK. */
const BIG_REMOVAL = 0.2
const LIST_LIMIT = 200

export function SheetImport({ current, onPublish, onClose }: Props) {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [reading, setReading] = useState(false)
  const [error, setError] = useState<ReadErrorCode | null>(null)
  const [over, setOver] = useState(false)

  const read = async (file?: File) => {
    if (!file) return
    setReading(true)
    setError(null)
    setLoaded(null)
    try {
      const sheets = (await readWorkbook(file)).map((sheet) => ({ sheet, parsed: parseSheet(sheet.grid) }))
      const usable = sheets.findIndex((s) => s.parsed.ok && !s.sheet.hidden)
      if (!sheets.length) setError('broken')
      else setLoaded({ fileName: file.name, sheets, picked: usable === -1 ? 0 : usable })
    } catch (e) {
      setError(e instanceof WorkbookError ? e.code : 'broken')
    }
    setReading(false)
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    void read(e.dataTransfer.files[0])
  }

  const chosen = loaded?.sheets[loaded.picked]

  return (
    <section aria-labelledby="import-title" className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-line sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="import-title" className="text-xl font-extrabold">{t('admin.coverage.import.title')}</h2>
          <p className="mt-1 text-ink-500">{t('admin.coverage.import.hint')}</p>
        </div>
        <button type="button" onClick={onClose} className="shrink-0 rounded-full px-4 py-2 font-bold text-ink-700 hover:bg-cream">
          {t('admin.cancel')}
        </button>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        className={clsx(
          'mt-5 flex flex-wrap items-center justify-center gap-4 rounded-2xl border-2 border-dashed text-center transition',
          loaded ? 'p-4' : 'p-8',
          over ? 'border-brand-600 bg-brand-50' : 'border-ink-300 bg-cream',
        )}
      >
        <p className="font-semibold">
          {reading ? t('admin.coverage.import.reading') : loaded ? <bdi>{loaded.fileName}</bdi> : t('admin.coverage.import.drop')}
        </p>
        <button type="button" disabled={reading} onClick={() => inputRef.current?.click()} className="rounded-full bg-ink px-5 py-2.5 font-bold text-white hover:bg-brand-600 disabled:opacity-50">
          {loaded ? t('admin.coverage.import.another') : t('admin.coverage.import.choose')}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.xlsm"
          aria-label={t('admin.coverage.import.choose')}
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            void read(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-2xl bg-brand-50 px-4 py-3 font-semibold text-brand-800">
          {t(`admin.coverage.import.errors.${error}`)}
        </p>
      )}

      {loaded && loaded.sheets.length > 1 && (
        <fieldset className="mt-5">
          <legend className="text-sm font-extrabold">{t('admin.coverage.import.whichSheet')}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {loaded.sheets.map(({ sheet, parsed }, i) => (
              <button
                key={`${i}-${sheet.name}`}
                type="button"
                aria-pressed={i === loaded.picked}
                onClick={() => setLoaded({ ...loaded, picked: i })}
                className={clsx('rounded-full px-4 py-2 text-sm font-bold ring-1', i === loaded.picked ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white ring-line hover:ring-brand-600')}
              >
                <bdi>{sheet.name}</bdi> · {parsed.ok ? parsed.rows.length : t('admin.coverage.import.notAreas')}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {chosen && !chosen.parsed.ok && (
        <div role="alert" className="mt-5 rounded-2xl bg-brand-50 p-4 text-brand-900">
          <p className="font-bold">{t('admin.coverage.import.noColumns')}</p>
          <p className="mt-1">{t('admin.coverage.import.missing', { list: chosen.parsed.missing.map((m) => t(`admin.coverage.columns.${m}`)).join('، ') })}</p>
          {chosen.parsed.found.length > 0 && <p className="mt-1 text-sm">{t('admin.coverage.import.found', { list: chosen.parsed.found.join(' · ') })}</p>}
        </div>
      )}

      {loaded && chosen?.parsed.ok && (
        <Review key={`${loaded.fileName}-${loaded.picked}`} parsed={chosen.parsed} sheetName={chosen.sheet.name} fileName={loaded.fileName} current={current} onPublish={onPublish} />
      )}
    </section>
  )
}

type ReviewProps = { parsed: Extract<ParsedSheet, { ok: true }>; sheetName: string; fileName: string; current: RemoteAreaRow[]; onPublish: Props['onPublish'] }

function Review({ parsed, sheetName, fileName, current, onPublish }: ReviewProps) {
  const { t } = useTranslation()
  const [label, setLabel] = useState(sheetName)
  const [keepManual, setKeepManual] = useState(true)
  const [accepted, setAccepted] = useState(false)
  const [publishing, setPublishing] = useState(false)

  // Areas typed in from the dashboard that the new sheet doesn't have.
  const manual = useMemo(() => diffRows(current, parsed.rows).removed.filter((r) => r.manual === 'added'), [current, parsed.rows])
  const next = useMemo(() => {
    if (!keepManual || !manual.length) return parsed.rows
    const last = Math.max(0, ...parsed.rows.map((r) => r.row))
    return [...parsed.rows, ...manual.map((r, i) => ({ ...r, row: last + 1 + i }))]
  }, [parsed.rows, manual, keepManual])
  const diff = useMemo(() => diffRows(current, next), [current, next])

  const issues = useMemo(() => {
    const groups = new Map<IssueCode, typeof parsed.issues>()
    for (const i of parsed.issues) groups.set(i.code, [...(groups.get(i.code) ?? []), i])
    return [...groups]
  }, [parsed])

  const bigRemoval = current.length > 0 && diff.removed.length / current.length >= BIG_REMOVAL
  const nothingNew = !diff.added.length && !diff.removed.length && !diff.changed.length
  const blocked = !next.length || !label.trim() || (bigRemoval && !accepted) || nothingNew

  const publish = async () => {
    setPublishing(true)
    // On success the panel closes; on failure the page shows why and this stays as it was.
    if (!(await onPublish(next, { label: label.trim(), sourceFile: fileName }))) setPublishing(false)
  }

  const describe = (r: RemoteAreaRow) => (r.pickup || t('coverage.noPoint')) + (r.days.length && r.days.length < 7 ? ` · ${r.days.map((d) => t(`coverage.days.${d}`)).join('، ')}` : '')

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-6 space-y-4">
      <h3 className="text-lg font-extrabold">{t('admin.coverage.import.review')}</h3>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(
          [
            ['total', next.length, 'text-ink'],
            ['added', diff.added.length, 'text-brand-700'],
            ['removed', diff.removed.length, 'text-emerald-700'],
            ['changed', diff.changed.length, 'text-amber-700'],
          ] as const
        ).map(([k, n, tone]) => (
          <div key={k} className="rounded-2xl bg-cream p-4">
            <dd className={clsx('text-2xl font-extrabold', tone)}>{n}</dd>
            <dt className="text-sm font-semibold text-ink-700">{t(`admin.coverage.import.${k}`)}</dt>
          </div>
        ))}
      </dl>

      {nothingNew && <p className="rounded-2xl bg-emerald-50 px-4 py-3 font-semibold text-emerald-900">{t('admin.coverage.import.same')}</p>}

      <Changes title={t('admin.coverage.import.addedList')} rows={diff.added.map((r) => ({ row: r, note: describe(r) }))} />
      <Changes title={t('admin.coverage.import.removedList')} rows={diff.removed.map((r) => ({ row: r, note: r.manual ? t('admin.coverage.manual') : '' }))} />
      <Changes
        title={t('admin.coverage.import.changedList')}
        rows={diff.changed.map(({ before, after }) => ({ row: after, note: `${describe(before)} ← ${describe(after)}${before.manual === 'edited' ? ` (${t('admin.coverage.import.overridesEdit')})` : ''}` }))}
      />

      {issues.length > 0 && (
        <details className="rounded-2xl bg-amber-50 ring-1 ring-amber-200">
          <summary className="cursor-pointer px-4 py-3 font-bold text-amber-950">⚠️ {t('admin.coverage.import.issues', { n: parsed.issues.length })}</summary>
          <div className="space-y-3 px-4 pb-4 text-amber-950">
            {issues.map(([code, list]) => (
              <div key={code}>
                <p className="font-semibold">{t(`admin.coverage.issues.${code}`)} ({list.length})</p>
                <p className="text-sm leading-6">{list.slice(0, 25).map((i) => `${i.detail} (${t('admin.coverage.rowN', { n: i.row })})`).join(' · ')}{list.length > 25 && ' …'}</p>
              </div>
            ))}
          </div>
        </details>
      )}

      {manual.length > 0 && (
        <label className="flex items-start gap-3 rounded-2xl bg-cream p-4">
          <input type="checkbox" checked={keepManual} onChange={(e) => setKeepManual(e.target.checked)} className="mt-1 size-5 accent-brand-600" />
          <span>
            <span className="font-bold">{t('admin.coverage.import.keepManual', { n: manual.length })}</span>
            <span className="block text-sm text-ink-500">{manual.slice(0, 8).map((r) => r.area).join('، ')}{manual.length > 8 && ' …'}</span>
          </span>
        </label>
      )}

      {bigRemoval && (
        <label className="flex items-start gap-3 rounded-2xl bg-brand-50 p-4 text-brand-900 ring-1 ring-brand-300">
          <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-1 size-5 accent-brand-600" />
          <span>
            <span className="font-bold">{t('admin.coverage.import.bigRemoval', { n: diff.removed.length, total: current.length })}</span>
            <span className="block text-sm">{t('admin.coverage.import.bigRemovalHint')}</span>
          </span>
        </label>
      )}

      <div className="flex flex-wrap items-end gap-3 border-t border-line pt-4">
        <label className="min-w-52 flex-1">
          <span className="text-sm font-extrabold">{t('admin.coverage.import.label')}</span>
          <span className="block text-xs text-ink-500">{t('admin.coverage.import.labelHint')}</span>
          <input value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} className="field mt-1.5" />
        </label>
        <button type="button" disabled={blocked || publishing} onClick={publish} className="rounded-full bg-brand-600 px-6 py-3 font-extrabold text-white shadow-brand hover:bg-brand-700 disabled:opacity-50 disabled:shadow-none">
          {publishing ? t('admin.coverage.import.publishing') : t('admin.coverage.import.publish', { n: next.length })}
        </button>
      </div>
    </motion.div>
  )
}

function Changes({ title, rows }: { title: string; rows: { row: RemoteAreaRow; note: string }[] }) {
  const { t } = useTranslation()
  if (!rows.length) return null
  return (
    <details className="rounded-2xl ring-1 ring-line">
      <summary className="cursor-pointer px-4 py-3 font-bold">{title} ({rows.length})</summary>
      <ul className="max-h-72 divide-y divide-line overflow-y-auto border-t border-line px-4">
        {rows.slice(0, LIST_LIMIT).map(({ row, note }, i) => (
          <li key={i} className="py-2">
            <span className="font-semibold">{row.area}</span> <span className="text-sm text-ink-500">· {branchName(row.branch)}</span>
            {note && <span className="block text-sm text-ink-700">{note}</span>}
          </li>
        ))}
        {rows.length > LIST_LIMIT && <li className="py-2 text-sm text-ink-500">{t('admin.coverage.andMore', { n: rows.length - LIST_LIMIT })}</li>}
      </ul>
    </details>
  )
}
