import type { ReactNode } from 'react'
import { motion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'
import { MapPinIcon } from '@/components/icons/GuideIcons'
import { normalize } from '../coverage/text.ts'
import { clock, DAY, isOpenAt } from './hours.ts'
import { arabicName, governorateOf, splitCode } from './names.ts'
import type { AreaGroup, BranchInfo, Person } from './types.ts'
import { whereOf, type PlaceHit } from './placeSearch.ts'
import { BranchAreas } from './BranchAreas.tsx'
import { useCopy } from './useCopy.ts'

function CopyButton({ text, what }: { text: string; what: string }) {
  const { t } = useTranslation()
  const { copied, copy } = useCopy()
  return (
    <button type="button" onClick={() => copy('it', text)} aria-label={copied ? t('branches.copied') : t('branches.copyWhat', { what })} className={clsx('grid size-10 shrink-0 place-items-center rounded-full transition-colors', copied ? 'text-emerald-700' : 'text-ink-500 hover:bg-cream hover:text-ink')}>
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {copied ? <path d="m5 12.5 4.5 4.5L19 7.5" strokeWidth="2.4" /> : <><rect x="9" y="9" width="11" height="11" rx="3" /><path d="M5.5 15A1.5 1.5 0 0 1 4 13.5v-7A2.5 2.5 0 0 1 6.5 4h7A1.5 1.5 0 0 1 15 5.5" /></>}
      </svg>
    </button>
  )
}

function Value({ text, what, href, strong }: { text: string; what: string; href?: string; strong?: boolean }) {
  const style = clsx('min-w-0 break-words', strong ? 'text-lg font-bold tabular-nums' : 'text-ink-700')
  return (
    <div className="flex items-center justify-between gap-2">
      {href ? <a href={href} dir="ltr" aria-label={`${what}: ${text}`} className={clsx(style, 'hover:text-brand-700')}>{text.split('@')[0]}{text.includes('@') && <><wbr />@{text.split('@')[1]}</>}</a> : <span className={style}>{what} <bdi className="tabular-nums">{text}</bdi></span>}
      <CopyButton text={text} what={what} />
    </div>
  )
}

function Contact({ role, person }: { role: string; person?: Person }) {
  const { t } = useTranslation()
  return (
    <section className="min-w-0 border-t border-line pt-4 text-sm">
      <h3 className="text-ink-500">{role}</h3>
      {person ? (
        <>
          <p className="mb-1 text-base font-bold rtl:text-right" dir="ltr">{person.name}</p>
          {person.phones.map((p) => <Value key={p} text={p} what={t('branches.phone')} href={`tel:${p}`} strong />)}
          {person.email ? <Value text={person.email} what={t('branches.email')} href={`mailto:${person.email}`} /> : <p className="py-2 text-ink-500">{t('branches.noEmail')}</p>}
          {person.id && <Value text={person.id} what={t('branches.id')} />}
        </>
      ) : (
        <p className="mt-1">{t('branches.missing')}</p>
      )}
    </section>
  )
}

const Doubt = ({ children }: { children: ReactNode }) => <p className="mt-3 rounded-2xl bg-amber-100 px-4 py-3 text-sm text-amber-950">{children}</p>

type Props = { branch: BranchInfo; people: Person[]; staffReady: boolean; loading: boolean; now: number
  /** What the branch serves; null = the areas sheet isn't published. */
  groups: AreaGroup[] | null
  /** The searched places that led here. */
  places: PlaceHit[]
  onGovernorate: (name: string) => void
}

export function BranchDetail({ branch, people, staffReady, loading, now, groups, places, onGovernorate }: Props) {
  const { t } = useTranslation()
  const { copied, copy } = useCopy()
  const name = arabicName(branch.code)
  const unit = branch.region === 'project' || branch.region === 'hub'
  const title = unit ? name : t(splitCode(branch.code).type === 'DC' ? 'branches.dcName' : 'branches.brName', { name })
  const governorate = governorateOf(branch.code)
  // "المعادي is served by the Maadi branch" goes without saying.
  const ledHere = places.filter((p) => normalize(p.name) !== normalize(name)).slice(0, 3)
  const time = (m: number) => clock(m, t('branches.am'), t('branches.pm'))
  const { hours } = branch
  const range = hours ? t('branches.hoursRange', { from: time(hours[0]), to: time(hours[1]) }) : branch.hoursText
  const open = hours && isOpenAt(hours, now)
  const reply = [title, branch.address && `${t('branches.address')}: ${branch.address}`, range && `${t('branches.hours')}: ${range}`, branch.map && `${t('branches.location')}: ${branch.map}`].filter(Boolean).join('\n')

  return (
    <motion.article initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }} aria-labelledby="branch-name" className="rounded-[2rem] bg-white px-5 py-7 sm:px-8 sm:py-8">
      {ledHere.length > 0 ? (
        ledHere.map((p, i) => <p key={i} className="text-ink-700">{t('branches.belongsTo', { place: t('branches.inPlace', { name: p.name, where: whereOf(p) }) })}</p>)
      ) : !unit && governorate && governorate !== name && (
        groups ? <button type="button" onClick={() => onGovernorate(governorate)} aria-label={t('branches.openGovernorate', { name: governorate })} className="-my-1 min-h-8 text-ink-500 underline decoration-ink-300 underline-offset-4 hover:text-brand-700">{governorate}</button> : <p className="text-ink-500">{governorate}</p>
      )}
      <h2 id="branch-name" className="text-3xl leading-tight font-bold sm:text-4xl sm:leading-tight">{title}</h2>
      <p className="mt-3 max-w-[56ch] leading-7 text-ink-700">{branch.address || t('branches.noAddress')}</p>
      {branch.check?.includes('address') && <Doubt>{t('branches.checkAddress')}</Doubt>}
      {branch.check?.includes('map') && <Doubt>{t('branches.checkMap')}</Doubt>}

      <div className="mt-5 flex flex-wrap gap-2">
        {branch.map && (
          <a href={branch.map} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-brand-600 px-5 text-[0.95rem] font-bold text-white transition-colors hover:bg-brand-700">
            <MapPinIcon className="size-5" />
            {t('branches.openMap')}
          </a>
        )}
        <button type="button" onClick={() => copy('reply', reply)} className="min-h-11 rounded-full bg-cream px-5 text-[0.95rem] font-bold transition-colors hover:bg-line">
          <span aria-live="polite">{copied ? t('branches.copied') : t('branches.copyReply')}</span>
        </button>
      </div>

      <section className="mt-8">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h3 className="text-lg font-bold">{range ? <bdi>{range}</bdi> : t('branches.hoursMissing')}</h3>
          {hours && <p className={clsx('font-bold', open ? 'text-emerald-700' : 'text-ink-500')}>{t(open ? 'branches.openNow' : 'branches.closedNow')}</p>}
        </div>
        {hours && (
          <>
            {/* The whole day, midnight to midnight; the ring is now. */}
            <div aria-hidden className="relative mt-4 mb-3 h-2 rounded-full bg-line">
              <span className={clsx('absolute inset-y-0 rounded-full', open ? 'bg-emerald-500' : 'bg-ink-300')} style={{ insetInlineStart: `${(hours[0] / DAY) * 100}%`, width: `${((hours[1] - hours[0]) / DAY) * 100}%` }} />
              <span className="absolute -top-1 -ms-2 size-4 rounded-full border-4 border-ink bg-white" style={{ insetInlineStart: `${(now / DAY) * 100}%` }} />
            </div>
            <p className="text-sm text-ink-500">{t('branches.hoursCaveat')}</p>
          </>
        )}
      </section>

      <div className="mt-8 grid gap-x-8 gap-y-6 sm:grid-cols-2">
        {!staffReady ? (
          <p className="border-t border-line pt-4 text-ink-500 sm:col-span-2">{t(loading ? 'branches.staffLoading' : 'branches.staffNotPublished')}</p>
        ) : unit ? (
          people.map((p) => <Contact key={p.id || p.name} role={t(`branches.roles.${p.role}`, { defaultValue: p.role })} person={p} />)
        ) : (
          (['manager', 'supervisor'] as const).map((role) => <Contact key={role} role={t(`branches.${role}`)} person={people.find((p) => p.role === role)} />)
        )}
      </div>

      {groups && !unit && <BranchAreas groups={groups} places={places} home={governorate} />}
    </motion.article>
  )
}
