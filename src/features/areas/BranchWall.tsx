import { useTranslation } from 'react-i18next'
import { arabicName, governorateOf } from '../branches/names.ts'
import type { BranchInfo } from '../branches/types.ts'
import { MapPatch } from './MapPatch.tsx'
import { whereOf, type Found, type PlaceHit } from './placeSearch.ts'

export type Tile = { branch: BranchInfo; areas: number; cities: number; found?: Found }

type Props = { tiles: Tile[]; governorate: string | null; /** The card that opens into (or came back from) the branch view. */ active: string | null; onOpen: (code: string) => void }

/** Every branch on the same plain card. Searching keeps only the branches that answer, each with the place that matched. */
export function BranchWall({ tiles, governorate, active, onOpen }: Props) {
  const { t } = useTranslation()
  const searching = tiles.some((x) => x.found) && !governorate
  // Names that only contain the query come after the real answers, under a heading of their own.
  const sure = tiles.filter((x) => x.found?.match === 'exact')
  const split = searching && sure.length > 0 && sure.length < tiles.length

  /** A city shared between branches: name some of its areas, so the agent can tell which one it is. */
  const sample = ({ kind, group }: PlaceHit) => {
    const shared = kind === 'city' && tiles.some((x) => x.found?.places.some((o) => o.kind === 'city' && o.group !== group && o.group.city === group.city && o.group.governorate === group.governorate))
    if (!shared) return null
    return group.areas.length ? t('areas.including', { list: group.areas.slice(0, 3).join('، ') }) : t('areas.unnamed')
  }

  const card = ({ branch, areas, cities, found }: Tile) => {
    const name = arabicName(branch.code)
    const home = governorateOf(branch.code)
    const places = found?.places ?? []
    return (
      <li key={branch.code}>
        <button
          type="button"
          onClick={() => onOpen(branch.code)}
          style={{ viewTransitionName: active === branch.code ? 'branch' : undefined }}
          className="group relative flex size-full flex-col items-start overflow-hidden rounded-3xl border border-line bg-white p-4 text-start transition-colors hover:border-ink focus-visible:border-ink sm:p-5"
        >
          <MapPatch code={branch.code} />
          <span className="relative text-xl font-bold sm:text-2xl">{name}</span>
          {searching ? (
            <span className="relative mt-2 block space-y-1 text-ink-700">
              {found?.match === 'name' && t('areas.sameName')}
              {places.slice(0, 2).map((p, k) => (
                <span key={k} className="block">
                  <span className="font-bold text-ink">{p.name}</span> {whereOf(p)}
                  {sample(p) && <span className="block text-ink-500">{sample(p)}</span>}
                </span>
              ))}
              {places.length > 2 && <span className="block text-ink-500">{t('areas.andMore', { n: places.length - 2 })}</span>}
            </span>
          ) : (
            <>
              {!governorate && <span className="relative text-ink-500">{home}</span>}
              <span className="relative mt-auto pt-6 text-ink-700">{areas || !cities ? t('areas.count', { count: areas }) : t('areas.onlyCities', { count: cities })}</span>
            </>
          )}
        </button>
      </li>
    )
  }
  const grid = (list: Tile[]) => (
    <ul className={searching ? 'grid auto-rows-fr gap-3 sm:grid-cols-2 lg:grid-cols-3' : 'grid auto-rows-fr grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5'}>{list.map(card)}</ul>
  )

  return split ? (
    <>
      {grid(sure)}
      <h2 className="mt-8 mb-3 text-lg text-ink-700">{t('areas.similar')}</h2>
      {grid(tiles.filter((x) => !sure.includes(x)))}
    </>
  ) : (
    grid(tiles)
  )
}
