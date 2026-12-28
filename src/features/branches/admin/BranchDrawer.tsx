import { useEffect, useState, type FormEvent } from 'react'
import { motion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import { Field } from '@/features/admin/fields'
import { branchProblems, fromBranchForm, isUnit, newPerson, toBranchForm, type BranchForm, type FormProblem, type PersonForm } from '../branchForm.ts'
import { arabicName } from '../names.ts'
import type { BranchRecord } from '../records.ts'
import type { BranchInfo } from '../types.ts'

type Props = {
  /** null = a new branch */
  record: BranchRecord | null
  info: BranchInfo[]
  onSave: (record: BranchRecord) => Promise<string | null>
  onClose: () => void
}

export function BranchDrawer({ record, info, onSave, onClose }: Props) {
  const { t, i18n } = useTranslation()
  const [initial] = useState(() => toBranchForm(record))
  const [form, setForm] = useState(initial)
  // Keys keep each person's fields in place when another one is removed.
  const [keys, setKeys] = useState(() => initial.people.map((_, i) => i))
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const set = (patch: Partial<BranchForm>) => setForm((f) => ({ ...f, ...patch }))
  const setPerson = (i: number, patch: Partial<PersonForm>) => setForm((f) => ({ ...f, people: f.people.map((p, j) => (j === i ? { ...p, ...patch } : p)) }))
  const problems = branchProblems(form, info, !record)
  const shown = (p: FormProblem) => tried && problems.has(p)
  const dirty = JSON.stringify(form) !== JSON.stringify(initial)
  const unit = record !== null && isUnit(record.info)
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
    if (problems.size) return setError(t('admin.branches.form.fix'))
    setSaving(true)
    setError(null)
    const failure = await onSave(fromBranchForm(form, record))
    if (failure) {
      setError(failure)
      setSaving(false)
    } else onClose()
  }

  const problem = (p: FormProblem, key: string) => shown(p) && <p className="mt-1 text-sm font-semibold text-brand-700">{t(`admin.branches.form.${key}`)}</p>
  const doubt = (field: 'address' | 'map', same: boolean) =>
    record?.info.check?.includes(field) && same && (
      <div className="mt-2 rounded-xl bg-amber-100 px-3 py-2 text-sm text-amber-950">
        <p className="font-semibold">{t(field === 'address' ? 'admin.branches.form.checkAddress' : 'admin.branches.form.checkMap')}</p>
        <label className="mt-1 flex min-h-8 cursor-pointer items-center gap-2 font-bold">
          <input type="checkbox" checked={form.confirmed.includes(field)} onChange={(e) => set({ confirmed: e.target.checked ? [...form.confirmed, field] : form.confirmed.filter((f) => f !== field) })} className="size-4 accent-brand-600" />
          {t('admin.branches.form.confirm')}
        </label>
      </div>
    )

  return (
    <div className="fixed inset-0 z-50">
      <motion.div aria-hidden initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={requestClose} className="absolute inset-0 bg-ink/40 backdrop-blur-sm" />
      <motion.form
        role="dialog"
        aria-modal="true"
        aria-labelledby="branch-title"
        onSubmit={submit}
        noValidate
        initial={{ x: fromX }}
        animate={{ x: 0 }}
        exit={{ x: fromX }}
        transition={{ type: 'spring', stiffness: 320, damping: 34 }}
        className="absolute inset-y-0 end-0 flex w-full max-w-xl flex-col bg-cream shadow-2xl"
      >
        <header className="flex items-center gap-3 bg-brand-600 px-5 py-4 text-white">
          <h2 id="branch-title" className="min-w-0 flex-1 truncate text-lg font-extrabold">{record ? `${t('admin.edit')} ${arabicName(record.info.code)}` : t('admin.branches.form.new')}</h2>
          <button type="button" onClick={requestClose} aria-label={t('admin.cancel')} className="grid size-9 place-items-center rounded-full text-xl hover:bg-white/15">×</button>
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-6">
          {!record && (
            <>
              <Field label={t('admin.branches.form.code')} hint={t('admin.branches.form.codeHint')} required>
                {(id) => (
                  <>
                    <input id={id} autoFocus value={form.code} aria-invalid={shown('code') || shown('twin')} onChange={(e) => set({ code: e.target.value })} className="field" />
                    {problem('code', 'required')}
                    {problem('twin', 'twin')}
                  </>
                )}
              </Field>
              <Field label={t('admin.branches.form.region')}>
                {(id) => (
                  <select id={id} value={form.region} onChange={(e) => set({ region: e.target.value })} className="field">
                    {(['cairo', 'east', 'south'] as const).map((r) => <option key={r} value={r}>{t(`admin.branches.form.regions.${r}`)}</option>)}
                  </select>
                )}
              </Field>
            </>
          )}

          <Field label={t('branches.address')}>
            {(id) => (
              <>
                <textarea id={id} rows={3} autoFocus={record !== null} value={form.address} onChange={(e) => set({ address: e.target.value })} className="field" />
                {doubt('address', form.address.trim() === record?.info.address)}
              </>
            )}
          </Field>

          <Field label={t('branches.location')} hint={t('admin.branches.form.mapHint')}>
            {(id) => (
              <>
                <input id={id} type="url" dir="ltr" value={form.map} aria-invalid={shown('map')} onChange={(e) => set({ map: e.target.value })} className="field" />
                {problem('map', 'badMap')}
                {doubt('map', form.map.trim() === record?.info.map)}
              </>
            )}
          </Field>

          <fieldset>
            <legend className="text-sm font-extrabold">{t('branches.hours')}</legend>
            <p className="mt-0.5 text-xs text-ink-500">{record?.info.hoursText ? t('admin.branches.form.hoursWas', { text: record.info.hoursText }) : t('admin.branches.form.hoursHint')}</p>
            <div className="mt-1.5 grid grid-cols-2 gap-3">
              {(['open', 'close'] as const).map((k) => (
                <label key={k} className="flex items-center gap-2 text-sm font-bold">
                  {t(`admin.branches.form.${k}`)}
                  <input type="time" value={form[k]} aria-invalid={shown('hours')} onChange={(e) => set({ [k]: e.target.value })} className="field min-w-0 flex-1" />
                </label>
              ))}
            </div>
            {problem('hours', 'badHours')}
          </fieldset>

          {form.people.map((p, i) => (
            <fieldset key={keys[i]} className="space-y-4 rounded-2xl bg-white p-4 ring-1 ring-line">
              <legend className="sr-only">{unit ? p.role || t('admin.branches.form.addPerson') : t(`branches.${p.role}`)}</legend>
              <div className="flex items-center justify-between gap-3">
                <p aria-hidden className="font-extrabold">{unit ? t(`branches.roles.${p.role}`, { defaultValue: p.role }) : t(`branches.${p.role}`)}</p>
                {unit && (
                  <button
                    type="button"
                    onClick={() => {
                      set({ people: form.people.filter((_, j) => j !== i) })
                      setKeys(keys.filter((_, j) => j !== i))
                    }}
                    className="text-sm font-bold text-brand-700 hover:underline"
                  >
                    {t('admin.branches.form.removePerson')}
                  </button>
                )}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {unit && (
                  <Field label={t('admin.branches.form.role')} className="sm:col-span-2">
                    {(id) => (
                      <>
                        <input id={id} value={p.role} aria-invalid={shown(`role${i}`)} onChange={(e) => setPerson(i, { role: e.target.value })} className="field" />
                        {problem(`role${i}`, 'required')}
                      </>
                    )}
                  </Field>
                )}
                <Field label={t('admin.branches.form.name')}>
                  {(id) => (
                    <>
                      <input id={id} dir="auto" value={p.name} aria-invalid={shown(`name${i}`)} onChange={(e) => setPerson(i, { name: e.target.value })} className="field" />
                      {problem(`name${i}`, 'required')}
                    </>
                  )}
                </Field>
                <Field label={t('branches.id')}>
                  {(id) => <input id={id} dir="ltr" value={p.id} onChange={(e) => setPerson(i, { id: e.target.value })} className="field" />}
                </Field>
                <Field label={t('admin.branches.form.phones')} hint={t('admin.branches.form.phonesHint')} className="sm:col-span-2">
                  {(id) => (
                    <>
                      <input id={id} dir="ltr" inputMode="tel" value={p.phones} aria-invalid={shown(`phones${i}`)} onChange={(e) => setPerson(i, { phones: e.target.value })} className="field" />
                      {problem(`phones${i}`, 'badPhones')}
                    </>
                  )}
                </Field>
                <Field label={t('branches.email')} className="sm:col-span-2">
                  {(id) => (
                    <>
                      <input id={id} type="email" dir="ltr" value={p.email} aria-invalid={shown(`email${i}`)} onChange={(e) => setPerson(i, { email: e.target.value })} className="field" />
                      {problem(`email${i}`, 'badEmail')}
                    </>
                  )}
                </Field>
              </div>
            </fieldset>
          ))}
          {unit && (
            <button
              type="button"
              onClick={() => {
                set({ people: [...form.people, newPerson()] })
                setKeys([...keys, Math.max(-1, ...keys) + 1])
              }}
              className="rounded-full bg-white px-4 py-2 font-bold ring-1 ring-line hover:ring-brand-600"
            >
              + {t('admin.branches.form.addPerson')}
            </button>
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
