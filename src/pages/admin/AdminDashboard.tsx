import { motion } from 'motion/react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { MapPinIcon, type IconComponent } from '@/components/icons/GuideIcons'
import { useAuth } from '@/features/auth/authContext'
import { useCoverage } from '@/features/coverage/coverageStore.ts'
import { GUIDE_SECTIONS, type GuideSection } from '@/features/guides/sections'
import { useGuideCollection } from '@/features/guides/useGuideCollection'

type CardProps = { to: string; title: string; count: number | null; accent: string; Icon: IconComponent; index: number }

function StatCard({ to, title, count, accent, Icon, index }: CardProps) {
  return (
    <motion.li initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.08 }}>
      <Link
        to={to}
        className={`group relative flex items-center gap-4 overflow-hidden rounded-3xl bg-gradient-to-br ${accent} p-5 text-white shadow-lg shadow-brand-900/15 transition hover:-translate-y-1`}
      >
        <div aria-hidden className="bg-speed-lines absolute inset-0 opacity-50" />
        <span className="relative grid size-12 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/25">
          <Icon className="size-7" />
        </span>
        <div className="relative">
          <p className="text-sm font-bold opacity-85">{title}</p>
          <p className="text-display text-3xl" dir="ltr">{count ?? '…'}</p>
        </div>
      </Link>
    </motion.li>
  )
}

function GuideCard({ section, index }: { section: GuideSection; index: number }) {
  const { t } = useTranslation()
  const { status, data } = useGuideCollection(section.collection)
  return <StatCard to={`/admin/${section.slug}`} title={t(`sections.${section.key}.title`)} count={status === 'loading' ? null : data.length} accent={section.accent} Icon={section.Icon} index={index} />
}

function CoverageCard({ index }: { index: number }) {
  const { t } = useTranslation()
  const coverage = useCoverage()
  return <StatCard to="/admin/coverage" title={t('coverage.title')} count={coverage.status === 'ready' ? coverage.rows.length : null} accent="from-ink-700 to-ink" Icon={MapPinIcon} index={index} />
}

export function AdminDashboard() {
  const { t } = useTranslation()
  const { user } = useAuth()

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-3xl font-extrabold">{t('admin.dashboard.title')}</h1>
      <p className="mt-1 text-ink/60">{t('admin.dashboard.welcome', { email: user?.email })}</p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {GUIDE_SECTIONS.map((s, i) => (
          <GuideCard key={s.slug} section={s} index={i} />
        ))}
        <CoverageCard index={GUIDE_SECTIONS.length} />
      </ul>
    </div>
  )
}
