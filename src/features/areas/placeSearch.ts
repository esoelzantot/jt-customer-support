import { contains, lettersOf, needleOf, type Letters } from '../coverage/contains.ts'
import { fromEnglishKeyboard, hasArabic, normalize, slack, soundOfArabic, soundOfLatin, spellingDistance, stem } from '../coverage/text.ts'
import { clearWinner, searchBranches } from '../branches/search.ts'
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

export type Answer =
  | { kind: 'empty' }
  | { kind: 'none' }
  /** One branch is responsible; `places` led to it, or it was opened by itself. */
  | { kind: 'branch'; branch: BranchInfo; places: PlaceHit[] }
  | { kind: 'governorate'; name: string }
  /** Several places fit. `guess`: nothing is written like that, these are close. */
  | { kind: 'choice'; places: PlaceHit[]; guess: boolean }

/** What the page should say for a query, given the branch that was picked for it, if any. */
export function answer(info: BranchInfo[], find: (q: string) => PlaceResult, query: string, picked: string | null, serving: (governorate: string) => Set<string>): Answer {
  const chosen = info.find((b) => b.code === picked)
  if (!query.trim()) return chosen ? { kind: 'branch', branch: chosen, places: [] } : { kind: 'empty' }

  const { hits, governorate } = find(query)
  const exact = hits.filter((h) => h.match === 'exact')
  if (chosen) {
    const here = (exact.length ? exact : hits).filter((h) => h.group.branch === chosen.code)
    return { kind: 'branch', branch: chosen, places: exact.length ? here : here.slice(0, 1) }
  }
  const only = (list: PlaceHit[]) => {
    const codes = new Set(list.map((h) => h.group.branch))
    return codes.size === 1 ? info.find((b) => codes.has(b.code)) : undefined
  }
  // One branch for the whole governorate still answers directly; otherwise the governorate shows all of its branches.
  if (governorate) {
    const whole = info.filter((b) => serving(governorate).has(b.code))
    return whole.length === 1 ? { kind: 'branch', branch: whole[0], places: exact.filter((h) => h.group.governorate === governorate) } : { kind: 'governorate', name: governorate }
  }
  const sure = only(exact)
  if (sure) return { kind: 'branch', branch: sure, places: exact }
  if (exact.length) return { kind: 'choice', places: hits, guess: false }
  const guess = hits[0]?.match === 'guess'
  const single = only(hits)
  if (single && !guess && hits.length <= 3) return { kind: 'branch', branch: single, places: hits.slice(0, 1) }
  if (hits.length) return { kind: 'choice', places: hits, guess }
  // Not a place: maybe the name of a branch.
  const named = searchBranches(info, query)
  const winner = clearWinner(named)
  return winner && named[0].score >= 75 ? { kind: 'branch', branch: winner, places: [] } : { kind: 'none' }
}
