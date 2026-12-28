import { motion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'
import { clock } from './hours.ts'
import { arabicName, splitCode } from './names.ts'
import type { BranchInfo, Person } from './types.ts'
import { useCopy } from './useCopy.ts'

type Copy = ReturnType<typeof useCopy>

/** Plain text that copies itself when clicked. */
function Value({ text, what, copied, copy, className }: { text: string; what: string; className?: string } & Copy) {
  const { t } = useTranslation()
  const done = copied === text
  return (
    <button type="button" onClick={() => copy(text, text)} aria-label={`${t('branches.copyWhat', { what })}: ${text}`} className={clsx('relative block min-h-9 max-w-full text-start break-words transition-colors hover:text-brand-700', className)}>
      <span className={clsx(done && 'invisible')}><bdi>{text.split('@')[0]}{text.includes('@') && <><wbr />@{text.split('@')[1]}</>}</bdi></span>
      <span aria-live="polite" className="absolute inset-0 flex items-center font-bold text-emerald-700">{done && t('branches.copied')}</span>
    </button>
  )
}

function Contact({ role, person, ...c }: { role: string; person?: Person } & Copy) {
  const { t } = useTranslation()
  return (
    <section className="min-w-0">
      <h3 className="text-ink-500">{role}</h3>
      {person ? (
        <>
          <p className="font-bold rtl:text-right" dir="ltr">{person.name}</p>
          {person.phones.map((p) => <Value key={p} text={p} what={t('branches.phone')} className="text-2xl font-bold tabular-nums" {...c} />)}
          {person.email ? <Value text={person.email} what={t('branches.email')} {...c} /> : <p className="text-ink-500">{t('branches.noEmail')}</p>}
          {person.id && <div className="flex items-center gap-1.5">{t('branches.id')} <Value text={person.id} what={t('branches.id')} className="tabular-nums" {...c} /></div>}
        </>
      ) : (
        <p>{t('branches.missing')}</p>
      )}
    </section>
  )
}

type Props = { branch: BranchInfo; people: Person[]; staffReady: boolean; loading: boolean }

export function BranchDetail({ branch, people, staffReady, loading }: Props) {
  const { t } = useTranslation()
  const c = useCopy()
  const name = arabicName(branch.code)
  const unit = branch.region === 'project' || branch.region === 'hub'
  const title = unit ? name : t(splitCode(branch.code).type === 'DC' ? 'branches.dcName' : 'branches.brName', { name })
  const time = (m: number) => clock(m, t('branches.am'), t('branches.pm'))
  const hours = branch.hours ? t('branches.hoursRange', { from: time(branch.hours[0]), to: time(branch.hours[1]) }) : branch.hoursText
  const reply = [title, branch.address && `${t('branches.address')}: ${branch.address}`, hours && `${t('branches.hours')}: ${hours}`, branch.map && `${t('branches.location')}: ${branch.map}`].filter(Boolean).join('\n')

  return (
    <motion.article initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }} aria-labelledby="branch-name">
      <h2 id="branch-name" className="text-4xl leading-tight font-bold sm:text-6xl sm:leading-tight">{title}</h2>
      <p className="mt-3 max-w-[46ch] text-xl leading-9 text-ink-700">{branch.address || t('branches.noAddress')}</p>
      <p className="mt-1 text-xl font-bold">{hours ? <bdi>{hours}</bdi> : <span className="font-normal text-ink-500">{t('branches.hoursMissing')}</span>}</p>
      {branch.check?.map((f) => <p key={f} className="mt-3 max-w-[60ch] text-amber-800">{t(f === 'address' ? 'branches.checkAddress' : 'branches.checkMap')}</p>)}

      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2">
        {branch.map && (
          <a href={branch.map} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center rounded-full bg-brand-600 px-7 font-bold text-white transition-colors hover:bg-brand-700">
            {t('branches.openMap')}
          </a>
        )}
        <button type="button" onClick={() => c.copy('reply', reply)} className="min-h-12 font-bold hover:text-brand-700">
          <span aria-live="polite">{c.copied === 'reply' ? t('branches.copied') : t('branches.copyReply')}</span>
        </button>
      </div>

      <div className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2">
        {!staffReady ? (
          <p className="text-ink-500 sm:col-span-2">{t(loading ? 'branches.staffLoading' : 'branches.staffNotPublished')}</p>
        ) : unit ? (
          people.map((p) => <Contact key={p.id || p.name} role={t(`branches.roles.${p.role}`, { defaultValue: p.role })} person={p} {...c} />)
        ) : (
          (['manager', 'supervisor'] as const).map((role) => <Contact key={role} role={t(`branches.${role}`)} person={people.find((p) => p.role === role)} {...c} />)
        )}
      </div>
      {people.length > 0 && <p className="mt-6 text-sm text-ink-500">{t('branches.copyHint')}</p>}
    </motion.article>
  )
}
