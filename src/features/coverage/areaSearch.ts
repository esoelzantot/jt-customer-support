import { branchGovernorate, branchName, agencyName } from './branches.ts'
import { contains, lettersOf, needleOf, type Letters, type Range } from './contains.ts'
import { interpret, type AreaInfo } from './interpret.ts'
import { TOWNS } from './places.ts'
import { fromEnglishKeyboard, hasArabic, isNumber, normalize, slack, soundOfArabic, soundOfLatin, spellingDistance, stem } from './text.ts'
import { WEEK, type DayKey, type RemoteAreaRow } from './types.ts'

export type { AreaInfo, Mode } from './interpret.ts'

/** exact = this is the place · near = probably what they meant · related = only shares a word */
export type MatchKind = 'exact' | 'near' | 'related'
/** An area whose name contains the typed text; `ranges` say where, for highlighting. */
export type AreaContaining = { info: AreaInfo; ranges: Range[]; score: number }
export type AreaMatch = { info: AreaInfo; kind: MatchKind; score: number }

export type Verdict =
  | 'empty'
  | 'served'
  | 'not-served'
  /** A listed area shares the name of a well-known (served) town in another governorate. */
  | 'ambiguous'
  /** Part of a name ("كفا", "عزبة"): the listed areas containing it are in `containing`. */
  | 'partial'
  /** A whole governorate or branch, not one place: its areas are in `within`. */
  | 'region'
  /** No exact name, but something close enough that the agent should check. */
  | 'unsure'
  /** Latin letters we couldn't turn into any area: never answer "served" to that. */
  | 'latin'

export type SearchResult = {
  query: string
  /** What we searched for instead, when the query was typed on an English keyboard layout. */
  understoodAs: string | null
  verdict: Verdict
  matches: AreaMatch[]
  /** Every listed area whose name contains the query, best first. Never cut short. */
  containing: AreaContaining[]
  /** Listed areas under the governorate or branch that was typed. */
  within: AreaInfo[]
  /** Listed areas whose pickup point is the searched place (so the place itself is served). */
  pickupFor: AreaInfo[]
  /** Set with 'ambiguous': the governorate of the well-known town. */
  townGovernorate: string | null
}

export type CoverageIndex = {
  areas: AreaInfo[]
  branches: string[]
  search: (query: string, limit?: number) => SearchResult
}

/* ============================================================
 * Words
 * ============================================================ */

/** Kinds of place. Two different kinds ("عزبة 3" / "قرية 3") are two different places. */
const KIND: Record<string, string> = {
  قريه: 'village', قري: 'village', عزبه: 'hamlet', عزب: 'hamlet', نجع: 'naga', نجوع: 'naga', مدينه: 'town', مركز: 'town', بندر: 'town', محافظه: 'town',
}
/** Words that don't identify a place on their own. */
const GENERIC = new Set([...Object.keys(KIND), 'منطقه', 'مناطق', 'شارع', 'طريق', 'تابعه', 'بالكامل', 'كامل', 'كل', 'و', 'او', 'من', 'في', 'عند', 'ال', 'فرع', 'توزيع', 'ريجن'])

const isGeneric = (stemmed: string) => GENERIC.has(stemmed)

type Name = {
  /** Stemmed words without the generic ones ("قرية الكفاح" → ["كفاح"]). */
  words: string[]
  key: string
  /** No spaces: "عبد الله" = "عبدالله". */
  compact: string
  /** Everything as typed, article and generic words included, no spaces. Survives slips like "انلهضة". */
  full: string
  kinds: Set<string>
}

function nameOf(normalized: string): Name {
  const stems = normalized.split(' ').filter(Boolean).map(stem)
  const own = stems.filter((w) => !isGeneric(w))
  const words = own.length ? own : stems
  return { words, key: words.join(' '), compact: words.join(''), full: normalized.replace(/ /g, ''), kinds: new Set(stems.flatMap((w) => KIND[w] ?? [])) }
}

const TOWN_BY_KEY = new Map(Object.entries(TOWNS).map(([name, governorate]) => [nameOf(normalize(name)).key, governorate]))
const townGovernorate = (key: string) => TOWN_BY_KEY.get(key) ?? null

/** Governorates that are not also a town, so "served" would be a meaningless answer. */
const REGION_ONLY = new Set(['القليوبية', 'الشرقية', 'الدقهلية', 'الغربية', 'المنوفية', 'البحيرة', 'شمال سيناء', 'جنوب سيناء', 'البحر الأحمر', 'الوادي الجديد'].map((g) => nameOf(normalize(g)).key))

/** For a query that is itself a town or governorate: its words are not "where the area is". */
const NOWHERE = new Set<string>()

const kindsClash = (a: Name, b: Name) => a.kinds.size > 0 && b.kinds.size > 0 && ![...a.kinds].some((k) => b.kinds.has(k))
const numbersOf = (n: Name) => n.words.filter(isNumber)
const numbersClash = (a: Name, b: Name) => {
  const x = numbersOf(a)
  const y = numbersOf(b)
  return x.length > 0 && y.length > 0 && !x.some((v) => y.includes(v))
}

/* ============================================================
 * Index
 * ============================================================ */

/** "كيلو 7 - 11 - 17 القنطرة" · "أ و ب" · "بحر البقر ( ام خلف)" → the separate names inside one cell. */
const splitCell = (area: string) =>
  area
    .split(/\s*[-–]\s+|\s+[-–]\s*|[،,/()\n]|\sو\s/)
    .map(normalize)
    .filter(Boolean)

type Entry = {
  info: AreaInfo
  whole: Name
  /** Each name in the cell that the area itself goes by. */
  names: Name[]
  /** Where it is: parent town in the cell, pickup point, branch, governorate. Disambiguates, never identifies. */
  context: Set<string>
  sounds: string[]
  letters: Letters
}

export function createCoverageIndex(rows: RemoteAreaRow[]): CoverageIndex {
  const areas = rows.map(interpret)
  const cells = areas.map((info) => splitCell(info.area))

  // In "جبر - اطسا" the last part is the parent town. It shows up as the tail of several different cells.
  const tails = new Map<string, Set<string>>()
  areas.forEach((info, i) => {
    const parts = cells[i]
    if (parts.length < 2) return
    const tail = parts[parts.length - 1]
    if (!tails.has(tail)) tails.set(tail, new Set())
    tails.get(tail)!.add(info.area)
  })
  const isParent = (part: string, i: number, count: number) => /(^| )تابعه( |$)/.test(part) || (count > 1 && i === count - 1 && (tails.get(part)?.size ?? 0) > 1)

  const entries: Entry[] = areas.map((info, i) => {
    const parts = cells[i]
    const own = parts.filter((p, j) => !isParent(p, j, parts.length))
    const parents = parts.filter((p, j) => isParent(p, j, parts.length))
    const names = (own.length ? own : parts).map(nameOf).filter((n) => n.words.some((w) => !isNumber(w)) || parts.length === 1)
    const where = [...parents, info.pickupPoint ?? '', branchName(info.branch), info.branch, branchGovernorate(info.branch) ?? '', agencyName(info.agency)]
    const context = new Set(where.flatMap((s) => normalize(s).split(' ').map(stem)).filter((w) => w && !isGeneric(w)))
    return { info, whole: nameOf(normalize(info.area)), names, context, sounds: names.map((n) => soundOfArabic(n.key)), letters: lettersOf(info.area) }
  })

  // Rare words say more than common ones ("الجديدة" is everywhere, "توشكي" is not).
  const seenIn = new Map<string, number>()
  for (const e of entries) for (const w of new Set(e.whole.words)) seenIn.set(w, (seenIn.get(w) ?? 0) + 1)
  const weight = (w: string) => Math.log(1 + entries.length / (seenIn.get(w) ?? 0.5))

  // Towns named as pickup points are served: customers collect there.
  const pickupTowns = new Map<string, AreaInfo[]>()
  for (const info of areas) {
    if (!info.pickupPoint) continue
    const keys = new Set(info.pickupPoint.split(/\s+(?:او|أو)\s+|\s[-–]\s|[،,/()]/).map((p) => nameOf(normalize(p)).key))
    for (const k of keys) if (k) pickupTowns.set(k, [...(pickupTowns.get(k) ?? []), info])
  }
  const pickupForName = (q: Name) => {
    const out = new Set<AreaInfo>(pickupTowns.get(q.key))
    // "ابو سمبل" → "ابو سمبل السياحي", but "سليم" must not reach "ساحل سليم".
    for (const [k, list] of pickupTowns) if (k.startsWith(`${q.key} `)) list.forEach((a) => out.add(a))
    return [...out]
  }

  // Areas by the governorate and by the branch they are under.
  const byRegion = new Map<string, AreaInfo[]>()
  for (const info of areas) {
    const keys = [branchGovernorate(info.branch), branchName(info.branch)].flatMap((n) => (n ? [nameOf(normalize(n)).key] : []))
    for (const k of new Set(keys)) byRegion.set(k, [...(byRegion.get(k) ?? []), info])
  }

  /** Best way one query word matches a name's words: 1 = same, less = prefix or misspelling, 0 = no. */
  function wordScore(q: string, words: string[], last: boolean) {
    let best = 0
    for (const w of words) {
      if (q === w) return 1
      if (isNumber(q) || isNumber(w)) continue
      if (w.startsWith(q) && (last ? q.length >= 2 : q.length >= 4)) best = Math.max(best, 0.9)
      else {
        const d = spellingDistance(q, w, slack(Math.min(q.length, w.length)))
        if (d !== Infinity) best = Math.max(best, 0.88 - 0.5 * (d / Math.max(q.length, w.length, 1)))
      }
    }
    return best
  }

  type Hit = { kind: MatchKind; score: number; whole: boolean }

  function matchEntry(q: Name, e: Entry): Hit | null {
    let best: Hit | null = null
    const offer = (h: Hit) => {
      if (!best || (h.kind === 'exact') > (best.kind === 'exact') || (h.kind === best.kind && h.score > best.score) || (best.kind === 'related' && h.kind === 'near')) best = h
    }

    if (e.whole.full === q.full) offer({ kind: 'exact', score: 1001, whole: true })
    else if (e.whole.compact === q.compact && !kindsClash(q, e.whole)) offer({ kind: 'exact', score: 1000, whole: true })

    else if (e.whole.words.length > (e.names[0]?.words.length ?? 0)) {
      const len = Math.min(q.full.length, e.whole.full.length)
      const d = spellingDistance(q.full, e.whole.full, slack(len))
      if (d !== Infinity) offer({ kind: 'near', score: 890 - 300 * (d / len), whole: true })
    }

    for (const n of e.names) {
      const whole = e.names.length === 1 && e.whole.key === n.key
      const clash = kindsClash(q, n)
      if (n.compact === q.compact || n.full === q.full) {
        offer({ kind: clash ? 'near' : 'exact', score: 990, whole })
        continue
      }

      // "توشكي اسوان": the name plus where it is. Extra words must fit this row's location.
      if (q.words.length > n.words.length && n.words.every((w) => q.words.includes(w))) {
        const extra = q.words.filter((w) => !n.words.includes(w))
        if (!clash && extra.every((w) => e.context.has(w))) offer({ kind: 'exact', score: 980, whole: true })
        else offer({ kind: 'near', score: 560, whole })
        continue
      }
      if (numbersClash(q, n)) continue

      // The whole name, misspelled and/or with different spacing ("العاصمهالاداريه", "اسللوم").
      for (const [a, b] of [[q.compact, n.compact], [q.full, n.full]]) {
        const len = Math.min(a.length, b.length)
        const d = spellingDistance(a, b, slack(Math.min(q.compact.length, n.compact.length)))
        if (d !== Infinity) offer({ kind: 'near', score: 880 - 300 * (d / len) - (clash ? 60 : 0), whole })
      }
      // Still typing.
      if (q.compact.length >= 2 && n.compact.startsWith(q.compact)) offer({ kind: 'near', score: 800 + 60 * (q.compact.length / n.compact.length), whole })

      // Word by word. Location words count for the query, not for identifying the name.
      const scores = q.words.map((w, i) => wordScore(w, n.words, i === q.words.length - 1))
      const total = q.words.reduce((s, w) => s + weight(w), 0)
      const got = q.words.reduce((s, w, i) => s + weight(w) * (scores[i] || (e.context.has(w) ? 0.6 : 0)), 0) / total
      const hits = scores.filter(Boolean).length
      if (!hits) continue
      const covered = hits / n.words.length
      const all = scores.every(Boolean) || q.words.every((w, i) => scores[i] || e.context.has(w))
      const sure = scores.some((s) => s >= 0.9)
      if (all && covered >= 0.5 && (sure || covered === 1)) offer({ kind: 'near', score: 400 + 200 * got + 120 * Math.min(covered, 1), whole })
      else if (sure && got >= 0.5) offer({ kind: 'related', score: 100 + 200 * got + 60 * Math.min(covered, 1), whole })
    }
    return best
  }

  function searchName(query: string, normalized: string, limit: number, understoodAs: string | null): SearchResult {
    const q = nameOf(normalized)
    const pickupFor = pickupForName(q)
    const knownTown = !q.kinds.size || q.kinds.has('town') ? townGovernorate(q.key) : null
    const genericOnly = q.words.every(isGeneric)
    // Half a name ("ابو") starts many pickup points without being one.
    const isTown = !genericOnly && (knownTown !== null || pickupTowns.has(q.key) || (q.words.length > 1 && pickupFor.length > 0))
    const within = byRegion.get(q.key) ?? []
    const isRegion = REGION_ONLY.has(q.key) || (within.length > 0 && /^(محافظه|فرع|مركز توزيع) /.test(normalized))

    const needle = needleOf(normalized)
    const containing: AreaContaining[] = []
    for (const e of entries) {
      const hit = contains(needle, e.letters, isTown || isRegion ? NOWHERE : e.context, (w) => !genericOnly && !isRegion && isGeneric(stem(w)))
      if (hit && !(kindsClash(q, e.whole) && hit.score < 1000)) containing.push({ info: e.info, ranges: hit.ranges, score: hit.score - e.info.area.length * 0.5 })
    }
    containing.sort((a, b) => b.score - a.score || a.info.row - b.info.row)

    const matches: AreaMatch[] = []
    for (const e of entries) {
      const hit = matchEntry(q, e)
      if (!hit) continue
      // "دمياط - الطريق الدولى" is a road in Damietta, not Damietta.
      const kind = hit.kind === 'exact' && isTown && !hit.whole ? 'related' : hit.kind
      matches.push({ info: e.info, kind, score: hit.score - e.info.area.length * 0.1 })
    }
    const rank = { exact: 2, near: 1, related: 0 }
    matches.sort((a, b) => rank[b.kind] - rank[a.kind] || b.score - a.score)

    const exact = matches.filter((m) => m.kind === 'exact')
    const near = matches.filter((m) => m.kind === 'near')
    const elsewhere = knownTown !== null && exact.length > 0 && exact.every((m) => branchGovernorate(m.info.branch) !== knownTown)

    const verdict: Verdict = exact.length
      ? elsewhere ? 'ambiguous' : 'not-served'
      : isRegion ? 'region'
      : isTown ? 'served'
      : containing.length ? 'partial'
      : near.length ? 'unsure'
      : genericOnly || q.full.length < 3 ? 'empty' : 'served'
    // Keep far spellings out once we know the place.
    const shown = exact.length ? [...exact, ...near.filter((m) => m.score >= 700).slice(0, 5)] : matches
    return { query, understoodAs, verdict, matches: shown.slice(0, limit), containing, within, pickupFor, townGovernorate: verdict === 'ambiguous' ? knownTown : null }
  }

  /** "Toshka" → توشكي, by rough pronunciation. Suggestions only. */
  function searchLatin(query: string, limit: number): SearchResult {
    const base = { query, understoodAs: null, containing: [], within: [], pickupFor: [], townGovernorate: null }
    const s = soundOfLatin(query).replace(/ /g, '')
    if (s.length < 3) return { ...base, verdict: 'latin', matches: [] }
    const matches: AreaMatch[] = []
    for (const e of entries) {
      let best = 0
      for (const sound of e.sounds) {
        const t = sound.replace(/ /g, '')
        if (t.length < 3) continue
        if (t === s) best = Math.max(best, 800)
        else {
          const d = spellingDistance(s, t, s.length >= 5 ? 1 : 0.5)
          if (d !== Infinity) best = Math.max(best, 700 - 250 * (d / s.length))
        }
      }
      if (best) matches.push({ info: e.info, kind: 'near', score: best - e.info.area.length * 0.1 })
    }
    matches.sort((a, b) => b.score - a.score)
    return { ...base, verdict: matches.length ? 'unsure' : 'latin', matches: matches.slice(0, limit) }
  }

  function search(query: string, limit = 30): SearchResult {
    const n = normalize(query)
    const letters = n.replace(/ /g, '')
    if (letters.length < 2) return { query, understoodAs: null, verdict: 'empty', matches: [], containing: [], within: [], pickupFor: [], townGovernorate: null }
    if (hasArabic(query) || !/[a-z]/i.test(query)) return searchName(query, n, limit, null)

    const retyped = fromEnglishKeyboard(query.trim())
    const viaKeyboard = searchName(query, normalize(retyped), limit, retyped)
    if (viaKeyboard.matches.some((m) => m.kind !== 'related' && m.score >= 700) || (retyped.length >= 3 && viaKeyboard.containing.length > 0) || (viaKeyboard.verdict === 'served' && townGovernorate(nameOf(normalize(retyped)).key))) return viaKeyboard
    return searchLatin(query, limit)
  }

  return { areas, branches: [...new Set(areas.map((a) => a.branch))], search }
}

/** Same place listed on several lines (one per pickup point) → one group. */
export function groupByPlace(list: AreaInfo[]) {
  const groups = new Map<string, AreaInfo[]>()
  for (const a of list) {
    const k = [normalize(a.area), a.branch, a.mode, a.days.join()].join('|')
    groups.set(k, [...(groups.get(k) ?? []), a])
  }
  return [...groups.values()]
}

/** Today's day key in Egypt time, for the "is it a serving day today?" hint. */
export function todayInEgypt(now = new Date()): DayKey {
  const name = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'Africa/Cairo' }).format(now).toLowerCase()
  return WEEK.find((d) => name.startsWith(d)) ?? 'sat'
}
