import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'
import { AREAS } from './areaSearch.ts'
import { AGENCY_NAMES, branchName } from './branches.ts'
import type { AgencyKey } from './remoteAreas.ts'

/** Browse every listed area by region → branch, for agents who'd rather scan than search. */
export function BranchBrowser({ onPick }: { onPick: (name: string) => void }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState<string | null>(null)

  const groups = useMemo(() => {
    const byAgency = new Map<AgencyKey, Map<string, typeof AREAS>>()
    for (const a of AREAS) {
      if (!byAgency.has(a.agency)) byAgency.set(a.agency, new Map())
      const m = byAgency.get(a.agency)!
      m.set(a.branch, [...(m.get(a.branch) ?? []), a])
    }
    return [...byAgency.entries()].map(([agency, branches]) => ({
      agency,
      branches: [...branches.entries()].sort((x, y) => y[1].length - x[1].length),
    }))
  }, [])

  return (
    <div className="space-y-6">
      {groups.map(({ agency, branches }) => (
        <section key={agency}>
          <p className="mb-3 text-sm font-bold text-ink-500">{AGENCY_NAMES[agency]}</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {branches.map(([code, areas]) => {
              const isOpen = open === code
              const limited = areas.filter((a) => a.mode === 'limited').length
              return (
                <motion.div key={code} layout className={clsx('overflow-hidden rounded-2xl bg-white ring-1 transition-colors', isOpen ? 'ring-brand-200 sm:col-span-2 lg:col-span-3' : 'ring-line')}>
                  <button type="button" onClick={() => setOpen(isOpen ? null : code)} aria-expanded={isOpen} className="flex w-full items-center gap-3 p-4 text-start">
                    <span className="text-display grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700" dir="ltr">
                      {areas.length}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold">{branchName(code)}</span>
                      <span className="block truncate text-xs text-ink-500" dir="ltr">{code}</span>
                    </span>
                    {limited > 0 && <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">🕒 {limited}</span>}
                    <svg viewBox="0 0 24 24" className={clsx('size-4 shrink-0 text-ink-500 transition-transform', isOpen && 'rotate-180')} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
                        <ul className="flex max-h-80 flex-wrap gap-1.5 overflow-y-auto border-t border-line p-4">
                          {areas.map((a) => (
                            <li key={a.row}>
                              <button
                                type="button"
                                onClick={() => onPick(a.area)}
                                title={a.area}
                                className="flex items-center gap-1.5 rounded-full bg-cream px-3 py-1 text-sm font-semibold transition hover:bg-brand-600 hover:text-white"
                              >
                                <span className={clsx('size-1.5 rounded-full', a.mode === 'limited' ? 'bg-amber-500' : 'bg-brand-600')} />
                                {a.area.length > 36 ? `${a.area.slice(0, 36)}…` : a.area}
                              </button>
                            </li>
                          ))}
                        </ul>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              )
            })}
          </div>
        </section>
      ))}
      <p className="text-xs text-ink-500">{t('coverage.legend')}</p>
    </div>
  )
}
