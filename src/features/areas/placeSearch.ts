import { contains, lettersOf, needleOf, type Letters } from '../coverage/contains.ts'
import { fromEnglishKeyboard, hasArabic, normalize, slack, soundOfArabic, soundOfLatin, spellingDistance, stem } from '../coverage/text.ts'
import { searchBranches } from '../branches/search.ts'
import type { AreaGroup, BranchInfo } from '../branches/types.ts'

/** exact = this is the place · part = its name contains the query · guess = a likely misspelling */
export type PlaceHit = { kind: 'city' | 'area'; name: string; group: AreaGroup; match: 'exact' | 'part' | 'guess'; score: number }
export type PlaceResult = { hits: PlaceHit[]; governorate: string | null }

/** "فارسكور، دمياط" for an area, "دمياط" for a city. */
export const whereOf = ({ kind, group }: PlaceHit) =>
  kind === 'city' || normalize(group.city) === normalize(group.governorate) ? group.governorate : `${group.city}، ${group.governorate}`

/** Kinds of place people add or leave out: "مدينة الشروق" = "الشروق". */
const KIND = new Set(['مدينه', 'مركز', 'منطقه', 'مناطق', 'قريه', 'عزبه', 'محافظه', 'حي'])
const stems = (s: string) => normalize(s).split(' ').filter(Boolean).map(stem)
const GOVERNORATE_ALIAS: Record<string, string> = { مطروح: 'مرسيمطروح' }

type Entry = { kind: 'city' | 'area'; name: string; group: AreaGroup; words: string[]; compact: string; context: Set<string>; letters: Letters }

/** Finds which branch serves an area or a city. */
export function createPlaceIndex(groups: AreaGroup[]) {
  const entries: Entry[] = groups.flatMap((group) => {
    const above = stems(group.governorate)
    const around = new Set([...stems(group.city), ...above])
    const entry = (kind: Entry['kind'], name: string, context: Set<string>): Entry => {
      const words = stems(name)
      return { kind, name, group, words, compact: words.join(''), context, letters: lettersOf(name) }
    }
    return [entry('city', group.city, new Set(above)), ...group.areas.map((a) => entry('area', a, around))]
  })
  const governorates = new Map(groups.map((g) => [stems(g.governorate).join(''), g.governorate]))
  const branchesOf = new Map<string, Set<string>>()
  const cityKey = (g: AreaGroup) => `${g.governorate}|${g.city}`
  for (const g of groups) branchesOf.set(cityKey(g), (branchesOf.get(cityKey(g)) ?? new Set()).add(g.branch))

  function run(text: string, latin: string | null): PlaceResult {
    const normalized = normalize(text)
    const typed = stems(text)
    const flat = typed.join('')
    if (flat.length < 2) return { hits: [], governorate: null }
    const bare = typed.filter((w) => !KIND.has(w))
    const bareFlat = bare.join('')
    const governorate = governorates.get(bareFlat) ?? governorates.get(GOVERNORATE_ALIAS[bareFlat]) ?? null
    const isPlace = (e: Entry, words: string[]) => {
      if (!words.length) return false
      if (e.compact === words.join('')) return true
      // "الروضة فارسكور": the name, then where it is.
      const rest = words.filter((w) => !e.words.includes(w))
      return rest.length > 0 && e.words.every((w) => words.includes(w)) && rest.every((w) => e.context.has(w))
    }
    const hit = (e: Entry, match: PlaceHit['match'], score: number): PlaceHit => ({ kind: e.kind, name: e.name, group: e.group, match, score })

    let exact = entries.filter((e) => isPlace(e, typed))
    if (!exact.length && bare.length < typed.length) exact = entries.filter((e) => isPlace(e, bare))
    // An area named after its city says nothing new, unless the city is shared between branches.
    const cities = new Set(exact.filter((e) => e.kind === 'city').map((e) => cityKey(e.group)))
    exact = exact.filter((e) => e.kind === 'city' || !cities.has(cityKey(e.group)) || branchesOf.get(cityKey(e.group))!.size > 1)

    const known = new Set(exact)
    const needle = needleOf(normalized)
    const parts: PlaceHit[] = []
    for (const e of entries) {
      if (known.has(e)) continue
      const c = contains(needle, e.letters, e.context, (w) => KIND.has(stem(w)))
      if (c) parts.push(hit(e, 'part', c.score + (e.kind === 'city' ? 50 : 0) - e.name.length))
    }
    parts.sort((a, b) => b.score - a.score)
    const hits = [...exact.map((e) => hit(e, 'exact', 2000)), ...parts]
    if (hits.length || governorate || flat.length < 3) return { hits, governorate }

    const sound = latin ? soundOfLatin(latin) : ''
    const guesses: PlaceHit[] = []
    for (const e of entries) {
      if (sound) {
        if (sound.length > 2 && soundOfArabic(e.name) === sound) guesses.push(hit(e, 'guess', 100))
        continue
      }
      const d = spellingDistance(flat, e.compact, slack(Math.min(flat.length, e.compact.length)))
      if (d !== Infinity) guesses.push(hit(e, 'guess', 100 - d * 10 + (e.kind === 'city' ? 1 : 0)))
    }
    return { hits: guesses.sort((a, b) => b.score - a.score), governorate: null }
  }

  return (query: string): PlaceResult => {
    if (hasArabic(query) || !/[a-z]/i.test(query)) return run(query, null)
    const retyped = run(fromEnglishKeyboard(query.trim()), null)
    if (retyped.governorate || retyped.hits.some((h) => h.match !== 'guess')) return retyped
    return run(query, query)
  }
}

/** A branch the search leads to, and why: the places it serves that match, or nothing but its own name. */
export type Found = { branch: BranchInfo; places: PlaceHit[]; match: PlaceHit['match'] | 'name' }
export type Answer = { found: Found[]; governorate: string | null }

/** Which branches answer a query, surest first. */
export function answer(info: BranchInfo[], groups: AreaGroup[], find: (q: string) => PlaceResult, query: string): Answer {
  const { hits, governorate } = find(query)
  const byCode = new Map(info.map((b) => [b.code, b]))
  if (governorate) {
    const serving = [...new Set(groups.filter((g) => g.governorate === governorate).map((g) => g.branch))]
    return { governorate, found: serving.map((c) => ({ branch: byCode.get(c)!, places: [], match: 'exact' })) }
  }
  const found = new Map<string, Found>()
  const add = (code: string, match: Found['match'], place?: PlaceHit) => {
    const f = found.get(code) ?? { branch: byCode.get(code)!, places: [], match }
    // Next to the place itself, names that merely contain it are noise.
    if (place && place.match === f.match) f.places.push(place)
    found.set(code, f)
  }
  const named = searchBranches(info, query).filter((h) => h.by === 'name')
  const sure = named.filter((h) => h.score >= 75)
  const real = hits.filter((h) => h.match !== 'guess')
  for (const h of real.filter((h) => h.match === 'exact')) add(h.group.branch, 'exact', h)
  // The Zagazig branch doesn't serve the city of Zagazig: it is shown too, but as a name, not as the answer.
  for (const h of sure) if (!found.has(h.branch.code)) add(h.branch.code, 'name')
  for (const h of real.filter((h) => h.match === 'part')) if (found.get(h.group.branch)?.match !== 'name') add(h.group.branch, 'part', h)
  if (!found.size) {
    for (const h of hits) add(h.group.branch, 'guess', h)
    for (const h of named) if (!found.has(h.branch.code)) add(h.branch.code, 'name')
  }
  return { governorate: null, found: [...found.values()] }
}
