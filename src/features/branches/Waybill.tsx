import type { ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'
import { Logo } from '@/components/brand/Logo'
import { MapPinIcon } from '@/components/icons/GuideIcons'
import { HoursBarcode } from './HoursBarcode.tsx'
import { clock, isOpenAt } from './hours.ts'
import { arabicName, governorateOf, splitCode } from './names.ts'
import type { BranchInfo, Person } from './types.ts'
import { useCopy } from './useCopy.ts'

type CopyProps = { id: string; text: string; copied: string | null; copy: (id: string, text: string) => void; what: string }
function CopyButton({ id, text, copied, copy, what }: CopyProps) {
  const { t } = useTranslation()
  const done = copied === id
  return (
    <button
      type="button"
      onClick={() => copy(id, text)}
      aria-label={t('branches.copyWhat', { what })}
      className={clsx('min-h-9 shrink-0 rounded-md px-2.5 text-sm font-semibold transition-colors', done ? 'bg-ink text-white' : 'text-brand-700 hover:bg-brand-50')}
    >
      <span aria-live="polite">{done ? t('branches.copied') : t('branches.copy')}</span>
    </button>
  )
}

const Missing = () => {
  const { t } = useTranslation()
  return <span className="text-ink-500">{t('branches.missing')}</span>
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-10 items-center gap-3 border-t border-line py-0.5">
      <dt className="w-16 shrink-0 text-sm text-ink-500">{label}</dt>
      <dd className="flex min-w-0 flex-1 items-center justify-between gap-x-2">{children}</dd>
    </div>
  )
}

function PersonBlock({ role, person, copied, copy, id }: { role: string; person?: Person; id: string } & Pick<CopyProps, 'copied' | 'copy'>) {
  const { t } = useTranslation()
  return (
    <section className="p-5 sm:p-6">
      <h3 className="text-sm text-ink-500">{role}</h3>
      {!person ? (
        <p className="mt-1 text-lg"><Missing /></p>
      ) : (
        <>
          <p className="mt-1 mb-3 text-lg font-bold rtl:text-right" dir="ltr">{person.name || t('branches.missing')}</p>
          <dl>
            <Line label={t('branches.phone')}>
              {person.phones.length === 0 && <Missing />}
              <span className="w-full empty:hidden">
                {person.phones.map((p) => (
                  <span key={p} className="flex items-center justify-between gap-2">
                    <a href={`tel:${p}`} dir="ltr" className="text-lg font-bold tabular-nums hover:text-brand-700 hover:underline">{p}</a>
                    <CopyButton id={`${id}-${p}`} text={p} copied={copied} copy={copy} what={t('branches.phone')} />
                  </span>
                ))}
              </span>
            </Line>
            <Line label={t('branches.email')}>
              {person.email ? (
                <>
                  <a href={`mailto:${person.email}`} dir="ltr" className="min-w-0 break-all hover:text-brand-700 hover:underline">{person.email}</a>
                  <CopyButton id={`${id}-mail`} text={person.email} copied={copied} copy={copy} what={t('branches.email')} />
                </>
              ) : (
                <Missing />
              )}
            </Line>
            <Line label={t('branches.id')}>
              {person.id ? (
                <>
                  <span dir="ltr" className="tabular-nums">{person.id}</span>
                  <CopyButton id={`${id}-id`} text={person.id} copied={copied} copy={copy} what={t('branches.id')} />
                </>
              ) : (
                <Missing />
              )}
            </Line>
          </dl>
        </>
      )}
    </section>
  )
}

type Props = { branch: BranchInfo; people: Person[]; staffReady: boolean; loading: boolean; now: number }

/** One branch as a shipping label: routing code, address, the day as a barcode, and a tear-off stub with the contacts. */
export function Waybill({ branch, people, staffReady, loading, now }: Props) {
  const { t } = useTranslation()
  const still = useReducedMotion()
  const { copied, copy } = useCopy()
  const { zone, place, type } = splitCode(branch.code)
  const name = arabicName(branch.code)
  const unit = branch.region === 'project' || branch.region === 'hub'
  const title = unit ? name : t(type === 'DC' ? 'branches.dcName' : 'branches.brName', { name })
  const time = (m: number) => clock(m, t('branches.am'), t('branches.pm'))
  const range = branch.hours && t('branches.hoursRange', { from: time(branch.hours[0]), to: time(branch.hours[1]) })
  const open = branch.hours && isOpenAt(branch.hours, now)
  const doubt = (f: 'address' | 'map') => branch.check?.includes(f)
  const reply = [title, branch.address && `${t('branches.address')}: ${branch.address}`, (range ?? branch.hoursText) && `${t('branches.hours')}: ${range ?? branch.hoursText}`, branch.map && `${t('branches.location')}: ${branch.map}`]
    .filter(Boolean)
    .join('\n')

  return (
    <div className="overflow-hidden px-1 pb-10">
      <motion.article
        initial={still ? false : { y: '-100%' }}
        animate={{ y: 0 }}
        transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
        aria-labelledby="branch-name"
        className="bg-white shadow-card"
      >
        {/* Routing code */}
        <div dir="ltr" lang="en" className="flex items-stretch border-b-2 border-ink">
          {zone && <span className="text-display grid shrink-0 place-items-center bg-ink px-4 text-4xl text-white sm:px-7 sm:text-6xl">{zone}</span>}
          <span className="text-display flex min-w-0 flex-1 items-center px-4 py-4 text-2xl leading-tight break-words sm:px-6 sm:text-5xl">{place}</span>
          <span className="hidden shrink-0 items-center pe-6 sm:flex"><Logo className="h-7" /></span>
        </div>

        <div className="grid lg:grid-cols-[1.15fr_1fr]">
          {/* Address */}
          <div className="flex flex-col p-5 sm:p-7">
            <h2 id="branch-name" className="text-3xl font-bold sm:text-4xl">{title}</h2>
            {!unit && <p className="mt-1 text-ink-500">{[governorateOf(branch.code), t(`branches.regions.${branch.region}`, { defaultValue: branch.region })].filter(Boolean).join('، ')}</p>}
            <p className="mt-5 max-w-[52ch] text-lg leading-8">{branch.address || <Missing />}</p>
            {doubt('address') && <p className="mt-3 rounded-md bg-amber-100 px-3 py-2 font-semibold text-amber-950">{t('branches.checkAddress')}</p>}
            {doubt('map') && <p className="mt-3 rounded-md bg-amber-100 px-3 py-2 font-semibold text-amber-950">{t('branches.checkMap')}</p>}
            <div className="mt-auto flex flex-wrap gap-2 pt-6">
              {branch.map && (
                <a href={branch.map} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-md bg-brand-600 px-5 font-bold text-white transition-colors hover:bg-brand-700">
                  <MapPinIcon className="size-5" />
                  {t('branches.openMap')}
                </a>
              )}
              <button type="button" onClick={() => copy('reply', reply)} className="min-h-11 rounded-md px-5 font-bold ring-2 ring-ink transition-colors ring-inset hover:bg-ink hover:text-white">
                <span aria-live="polite">{copied === 'reply' ? t('branches.copied') : t('branches.copyReply')}</span>
              </button>
            </div>
          </div>

          {/* Hours */}
          <div className="border-t-2 border-ink p-5 sm:p-7 lg:border-s-2 lg:border-t-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <h3 className="text-sm text-ink-500">{t('branches.hours')}</h3>
              {branch.hours && <p className={clsx('font-bold', open ? 'text-emerald-700' : 'text-brand-700')}>{t(open ? 'branches.openNow' : 'branches.closedNow')}</p>}
            </div>
            <p className="mt-1 mb-6 text-2xl font-bold">{range ?? (branch.hoursText ? <bdi>{branch.hoursText}</bdi> : <Missing />)}</p>
            <HoursBarcode hours={branch.hours} now={now} />
            <p className="mt-4 text-sm text-ink-500">{t(branch.hours ? 'branches.hoursCaveat' : 'branches.hoursMissing')}</p>
          </div>
        </div>

        {/* Tear-off stub */}
        <div className="relative border-t-2 border-dashed border-ink-300">
          <span aria-hidden className="absolute -start-3 -top-3 size-6 rounded-full bg-cream" />
          <span aria-hidden className="absolute -end-3 -top-3 size-6 rounded-full bg-cream" />
          {!staffReady ? (
            <p className="p-6 text-ink-500">{t(loading ? 'branches.staffLoading' : 'branches.staffNotPublished')}</p>
          ) : unit ? (
            <div className="grid divide-line md:grid-cols-2 lg:grid-cols-3">
              {people.map((p) => (
                <PersonBlock key={p.id || p.name} id={p.id || p.name} role={t(`branches.roles.${p.role}`, { defaultValue: p.role })} person={p} copied={copied} copy={copy} />
              ))}
            </div>
          ) : (
            <div className="grid divide-y-2 divide-line md:grid-cols-2 md:divide-x-2 md:divide-y-0">
              {(['manager', 'supervisor'] as const).map((role) => (
                <PersonBlock key={role} id={role} role={t(`branches.${role}`)} person={people.find((p) => p.role === role)} copied={copied} copy={copy} />
              ))}
            </div>
          )}
        </div>
      </motion.article>
    </div>
  )
}
