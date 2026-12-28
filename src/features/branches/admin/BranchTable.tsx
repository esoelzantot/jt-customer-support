import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { normalize, stem } from '../../coverage/text.ts'
import { gapsOf, isUnit } from '../branchForm.ts'
import { clock } from '../hours.ts'
import { arabicName, governorateOf, otherNames } from '../names.ts'
import type { BranchList } from '../records.ts'
import type { BranchInfo, Person } from '../types.ts'

type Props = { list: BranchList; onEdit: (code: string) => void; onDelete: (code: string) => void }
type Show = 'all' | 'gaps' | 'edited'

const words = (s: string) => normalize(s).split(' ').filter(Boolean).map(stem)

function Contact({ role, person }: { role: string; person?: Person }) {
  const { t } = useTranslation()
  return (
    <div className="min-w-0">
      <p className="text-ink-500">{role}</p>
      {person ? (
        <>
          <p className="font-bold break-words"><bdi>{person.name}</bdi></p>
          {person.phones.map((p) => <p key={p} className="tabular-nums"><bdi>{p}</bdi></p>)}
          {person.email && <p className="break-all"><bdi>{person.email}</bdi></p>}
          {person.id && <p className="text-ink-500 tabular-nums">{t('branches.id')} <bdi>{person.id}</bdi></p>}
        </>
      ) : (
        <p className="font-semibold text-amber-800">{t('branches.missing')}</p>
      )}
    </div>
  )
}

/** Every record with all its data; every typed word must appear somewhere in it. */
export function BranchTable({ list, onEdit, onDelete }: Props) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [show, setShow] = useState<Show>('all')
  const { info, staff } = list

  const rows = useMemo(
    () =>
      info.map((b) => {
        const people = staff[b.code] ?? []
        const text = [b.code, arabicName(b.code), governorateOf(b.code), ...otherNames(b.code), b.address, ...people.flatMap((p) => [p.name, p.id, p.email, ...p.phones])].join(' ')
        return { b, people, gaps: gapsOf(b, people), text: words(text).join(' ') }
      }),
    [info, staff],
  )
  const q = words(query)
  const shown = rows.filter((r) => (show === 'all' || (show === 'gaps' ? r.gaps.length > 0 : r.b.edited)) && q.every((w) => r.text.includes(w)))
  const hours = (b: BranchInfo) => (b.hours ? t('branches.hoursRange', { from: clock(b.hours[0]), to: clock(b.hours[1]) }) : b.hoursText)

  return (
    <div>
      <div className="flex flex-wrap gap-3">
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('admin.branches.filter')} aria-label={t('admin.branches.filter')} className="field min-w-56 flex-1" />
        <select value={show} onChange={(e) => setShow(e.target.value as Show)} aria-label={t('admin.branches.showLabel')} className="field w-auto max-w-full">
          {(['all', 'gaps', 'edited'] as const).map((s) => <option key={s} value={s}>{t(`admin.branches.show.${s}`)}</option>)}
        </select>
      </div>
      <p className="mt-3 text-sm text-ink-500" aria-live="polite">{t('admin.branches.count', { n: shown.length, total: info.length })}</p>

      {shown.length === 0 ? (
        <p className="mt-3 rounded-3xl border-2 border-dashed border-line p-10 text-center text-ink-500">{t('admin.branches.none')}</p>
      ) : (
        <ul className="mt-3 divide-y divide-line overflow-hidden rounded-3xl bg-white ring-1 ring-line">
          {shown.map(({ b, people, gaps }) => {
            const name = arabicName(b.code)
            return (
              <li key={b.code} className="grid grid-cols-1 gap-x-6 gap-y-4 p-5 text-sm sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_auto]">
                <div className="min-w-0 sm:col-span-2 lg:col-span-1">
                  <h3 className="text-lg font-extrabold">
                    {name}
                    {b.edited && <span className="ms-2 rounded-full bg-cream px-2 py-0.5 text-xs font-semibold text-ink-700 ring-1 ring-line">{t('admin.branches.editedTag')}</span>}
                  </h3>
                  <p className="text-ink-500"><bdi>{b.code}</bdi></p>
                  {b.address && <p className="mt-2 leading-relaxed">{b.address}</p>}
                  <p className="mt-1 flex flex-wrap gap-x-4">
                    {hours(b) && <bdi className="font-semibold">{hours(b)}</bdi>}
                    {b.map && <a href={b.map} target="_blank" rel="noreferrer" className="font-bold text-brand-700 hover:underline">{t('admin.branches.map')}</a>}
                  </p>
                  {gaps.length > 0 && <p className="mt-2 font-semibold text-amber-800">{gaps.map((g) => t(`admin.branches.issues.${g}`)).join('، ')}</p>}
                </div>
                {isUnit(b) ? (
                  <div className="grid gap-4 sm:col-span-2 sm:grid-cols-2">
                    {people.map((p, i) => <Contact key={i} role={t(`branches.roles.${p.role}`, { defaultValue: p.role })} person={p} />)}
                  </div>
                ) : (
                  (['manager', 'supervisor'] as const).map((role) => <Contact key={role} role={t(`branches.${role}`)} person={people.find((p) => p.role === role)} />)
                )}
                <div className="flex items-start gap-1 sm:col-span-2 lg:col-span-1">
                  <button type="button" onClick={() => onEdit(b.code)} aria-label={`${t('admin.edit')} ${name}`} className="min-h-10 rounded-full px-4 font-bold text-brand-700 ring-1 ring-line hover:bg-brand-50">{t('admin.edit')}</button>
                  <button type="button" onClick={() => onDelete(b.code)} aria-label={`${t('admin.delete')} ${name}`} className="min-h-10 rounded-full px-3 font-bold text-ink-500 hover:bg-brand-50 hover:text-brand-700">{t('admin.delete')}</button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
