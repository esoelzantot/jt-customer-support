import { contains, lettersOf, needleOf, type Letters } from '../coverage/contains.ts'
import { fromEnglishKeyboard, hasArabic, normalize, slack, soundOfArabic, soundOfLatin, spellingDistance, stem } from '../coverage/text.ts'
import { clearWinner, searchBranches, type BranchHit } from './search.ts'
import type { AreaGroup, BranchInfo } from './types.ts'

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

export type Answer = {
  /** The one branch the query leads to, if there is one. */
  branch: BranchInfo | null
  places: PlaceHit[]
  governorate: string | null
  /** Branches found by their own name, address or governorate. */
  named: BranchHit[]
}

/** Puts "a branch called …" and "an area called …" together. */
export function answer(info: BranchInfo[], findPlaces: (q: string) => PlaceResult, query: string): Answer {
  const all = searchBranches(info, query)
  let { hits: places, governorate } = findPlaces(query)
  const strong = all.some((h) => h.score > 55)
  // Never offer a guess next to a real match.
  if (strong) places = places.filter((h) => h.match !== 'guess')
  const named = !strong && places.some((h) => h.match !== 'guess') ? [] : all
  const exact = places.filter((h) => h.match === 'exact')
  // "القاهرة" is the governorate, not everything with القاهرة in its name.
  if (governorate) places = exact

  const only = (hits: PlaceHit[]) => {
    const codes = new Set(hits.map((h) => h.group.branch))
    return codes.size === 1 ? (info.find((b) => codes.has(b.code)) ?? null) : null
  }
  const winner = clearWinner(named)
  const winnerScore = winner ? named[0].score : 0
  let branch: BranchInfo | null
  if (exact.length) {
    // A city beats a village that shares its name, as long as the branch is called after it too (الفيوم, دمنهور).
    const city = only(exact.filter((h) => h.kind === 'city'))
    branch = winnerScore === 100 && city === winner ? winner : only(exact)
    // The Zagazig branch doesn't serve the city of Zagazig: show both instead of the wrong one.
    if (winnerScore === 100 && winner !== branch) branch = null
    // "القاهرة" is also written as a city of one branch; that is not the answer for the whole governorate.
    if (governorate && branch !== winner) branch = null
  } else if (winnerScore >= 75) branch = winner
  else if (governorate) branch = null
  else if (places.length) branch = places[0].match === 'guess' ? null : only(places)
  else branch = winner
  // Shown under the governorate already.
  if (governorate) places = places.filter((h) => h.kind !== 'city' || normalize(h.name) !== normalize(governorate))
  return { branch, places, governorate, named }
}
