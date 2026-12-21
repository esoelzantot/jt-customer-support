import { useEffect, useId, useState, type FormEvent } from 'react'
import { motion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'
import { Field } from '@/features/admin/fields'
import { composePickup, emptyForm, toForm, validateForm, type AreaForm } from '../areaForm.ts'
import type { AreaInfo } from '../areaSearch.ts'
import { AGENCY_KEYS, KNOWN_BRANCHES, agencyName, branchName, canonicalBranch } from '../branches.ts'
import { normalize } from '../text.ts'
import { WEEK, type RemoteAreaRow } from '../types.ts'

type Props = {
  /** null = a new area */
  row: RemoteAreaRow | null
  areas: AreaInfo[]
  onSave: (row: Omit<RemoteAreaRow, 'row' | 'manual'>) => Promise<string | null>
  onClose: () => void
}

const SERVICES = ['point', 'branch', 'limited', 'custom'] as const

export function AreaDrawer({ row, areas, onSave, onClose }: Props) {
  const { t, i18n } = useTranslation()
  const listId = useId()
  const [initial] = useState<AreaForm>(() => (row ? toForm(row) : emptyForm()))
  const [form, setForm] = useState(initial)
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const set = (patch: Partial<AreaForm>) => setForm((f) => ({ ...f, ...patch }))
  const errors = tried ? validateForm(form) : {}
  const dirty = JSON.stringify(form) !== JSON.stringify(initial)
  const branches = [...new Set([...areas.map((a) => a.branch), ...KNOWN_BRANCHES])].filter(Boolean).sort((a, b) => branchName(a).localeCompare(branchName(b), 'ar'))
  const twin = form.area.trim().length > 1 ? areas.find((a) => a.row !== row?.row && a.branch === form.branch && normalize(a.area) === normalize(form.area)) : undefined
  const fromX = i18n.dir() === 'rtl' ? '-100%' : '100%'

  const requestClose = () => {
    if (saving || (dirty && !window.confirm(t('admin.editor.discard')))) return
    onClose()
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && requestClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  })

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (Object.keys(validateForm(form)).length) return setError(t('admin.coverage.form.fix'))
    setSaving(true)
    setError(null)
    // The region follows the branch, unless this branch is new to the list.
    const agency = areas.find((a) => a.branch === form.branch)?.agency ?? form.agency
    const failure = await onSave({ area: form.area.replace(/\s+/g, ' ').trim(), branch: canonicalBranch(form.branch), agency, pickup: composePickup(form), days: WEEK.filter((d) => form.days.includes(d)) })
    if (failure) {
      setError(failure)
      setSaving(false)
    } else onClose()
  }

  const problem = (show?: true, key = 'required') => show && <p className="mt-1 text-sm font-semibold text-brand-700">{t(`admin.coverage.form.${key}`)}</p>
  const newBranch = Boolean(form.branch) && !areas.some((a) => a.branch === form.branch)

  return (
    <div className="fixed inset-0 z-50">
      <motion.div aria-hidden initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={requestClose} className="absolute inset-0 bg-ink/40 backdrop-blur-sm" />
      <motion.form
        role="dialog"
        aria-modal="true"
        aria-labelledby="area-title"
        onSubmit={submit}
        noValidate
        initial={{ x: fromX }}
        animate={{ x: 0 }}
        exit={{ x: fromX }}
        transition={{ type: 'spring', stiffness: 320, damping: 34 }}
        className="absolute inset-y-0 end-0 flex w-full max-w-xl flex-col bg-cream shadow-2xl"
      >
        <header className="flex items-center gap-3 bg-brand-600 px-5 py-4 text-white">
          <h2 id="area-title" className="min-w-0 flex-1 truncate text-lg font-extrabold">{row ? t('admin.coverage.form.edit') : t('admin.coverage.form.new')}</h2>
          <button type="button" onClick={requestClose} aria-label={t('admin.cancel')} className="grid size-9 place-items-center rounded-full text-xl hover:bg-white/15">×</button>
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-6">
          <Field label={t('admin.coverage.columns.area')} hint={t('admin.coverage.form.areaHint')} required>
            {(id) => (
              <>
                <input id={id} autoFocus value={form.area} aria-invalid={errors.area} onChange={(e) => set({ area: e.target.value })} className="field" />
                {problem(errors.area)}
                {twin && <p className="mt-1.5 rounded-xl bg-amber-100 px-3 py-2 text-sm font-semibold text-amber-950">{t('admin.coverage.form.twin', { point: twin.pickup || t('coverage.noPoint') })}</p>}
              </>
            )}
          </Field>

          <Field label={t('admin.coverage.columns.branch')} required>
            {(id) => (
              <>
                <select id={id} value={form.branch} aria-invalid={errors.branch} onChange={(e) => set({ branch: e.target.value })} className="field">
                  <option value="">{t('admin.coverage.form.pickBranch')}</option>
                  {branches.map((b) => (
                    <option key={b} value={b}>{branchName(b)} ({b})</option>
                  ))}
                </select>
                {problem(errors.branch)}
              </>
            )}
          </Field>
          {newBranch && (
            <Field label={t('admin.coverage.columns.agency')}>
              {(id) => (
                <select id={id} value={form.agency} onChange={(e) => set({ agency: e.target.value })} className="field">
                  <option value="">—</option>
                  {AGENCY_KEYS.map((a) => <option key={a} value={a}>{agencyName(a)}</option>)}
                </select>
              )}
            </Field>
          )}

          <fieldset>
            <legend className="text-sm font-extrabold">{t('admin.coverage.form.service')}</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {SERVICES.map((s) => (
                <label key={s} className={clsx('cursor-pointer rounded-2xl p-3.5 ring-1 transition has-focus-visible:ring-2', form.service === s ? 'bg-white ring-2 ring-brand-600' : 'bg-white/60 ring-line hover:ring-ink-300')}>
                  <input type="radio" name="service" value={s} checked={form.service === s} onChange={() => set({ service: s, custom: s === 'custom' && !form.custom ? composePickup(form) : form.custom })} className="sr-only" />
                  <span className="block font-bold">{t(`admin.coverage.form.services.${s}`)}</span>
                  <span className="block text-sm text-ink-500">{t(`admin.coverage.form.servicesHint.${s}`)}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {(form.service === 'point' || form.service === 'limited') && (
            <Field label={t('coverage.nearestPoint')} required={form.service === 'point'} hint={form.service === 'limited' ? t('admin.coverage.form.optional') : undefined}>
              {(id) => (
                <>
                  <input id={id} list={listId} value={form.point} aria-invalid={errors.point} onChange={(e) => set({ point: e.target.value })} className="field" />
                  <datalist id={listId}>
                    {[...new Set(areas.flatMap((a) => (a.branch === form.branch && a.pickupPoint ? a.pickupPoint : [])))].map((p) => <option key={p} value={p} />)}
                  </datalist>
                  {problem(errors.point)}
                </>
              )}
            </Field>
          )}
          {form.service === 'custom' && (
            <Field label={t('admin.coverage.columns.pickup')} hint={t('admin.coverage.form.customHint')} required>
              {(id) => (
                <>
                  <textarea id={id} rows={3} value={form.custom} aria-invalid={errors.custom} onChange={(e) => set({ custom: e.target.value })} className="field" />
                  {problem(errors.custom)}
                </>
              )}
            </Field>
          )}

          <fieldset>
            <legend className="text-sm font-extrabold">{t('coverage.servingDays')}</legend>
            <div className="mt-2 grid grid-cols-7 gap-1.5">
              {WEEK.map((d) => {
                const on = form.days.includes(d)
                return (
                  <button key={d} type="button" aria-pressed={on} onClick={() => set({ days: on ? form.days.filter((x) => x !== d) : [...form.days, d] })} className={clsx('rounded-xl py-2.5 text-xs font-bold transition sm:text-sm', on ? 'bg-ink text-white' : 'bg-white text-ink-500 ring-1 ring-line hover:ring-ink-300')}>
                    {t(`coverage.days.${d}`)}
                  </button>
                )
              })}
            </div>
            <div className="mt-2 flex gap-4 text-sm font-bold text-brand-700">
              <button type="button" onClick={() => set({ days: [...WEEK] })} className="hover:underline">{t('admin.coverage.form.allDays')}</button>
              <button type="button" onClick={() => set({ days: [] })} className="hover:underline">{t('admin.coverage.form.clearDays')}</button>
            </div>
            {problem(errors.days, 'daysRequired')}
          </fieldset>
          {form.service === 'limited' && (
            <Field label={t('admin.coverage.form.every')} hint={t('admin.coverage.form.everyHint')}>
              {(id) => <input id={id} type="number" min={1} max={30} inputMode="numeric" value={form.everyNDays} onChange={(e) => set({ everyNDays: e.target.value })} className="field w-32" />}
            </Field>
          )}
        </div>

        <footer className="flex items-center gap-3 border-t border-line bg-white px-5 py-4">
          {error && <p role="alert" className="min-w-0 flex-1 text-sm font-semibold text-brand-700">{error}</p>}
          <div className="ms-auto flex shrink-0 gap-2">
            <button type="button" onClick={requestClose} className="rounded-full px-5 py-2.5 font-bold text-ink-700 hover:bg-cream">{t('admin.cancel')}</button>
            <button type="submit" disabled={saving || !dirty} className="rounded-full bg-brand-600 px-6 py-2.5 font-extrabold text-white hover:bg-brand-700 disabled:opacity-50">
              {saving ? t('admin.editor.saving') : t('admin.editor.save')}
            </button>
          </div>
        </footer>
      </motion.form>
    </div>
  )
}
