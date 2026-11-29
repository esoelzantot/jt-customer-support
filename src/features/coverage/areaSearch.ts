import { BRANCH_NAMES } from './branches.ts'
import { REMOTE_AREAS, type DayKey, type RemoteAreaRow } from './remoteAreas.ts'

/* ============================================================
 * 1. Interpreting a row
 * ============================================================ */

export type Mode =
  /** Courier doesn't deliver inside: customer collects from the pickup point / branch. */
  | 'no-delivery'
  /** The sheet says the area is served, but only on set days or every N days. */
  | 'limited'

export type AreaInfo = RemoteAreaRow & {
  mode: Mode
  /** A clean place name to collect from, when column D is a place (not an instruction). */
  pickupPoint: string | null
  /** Column D when it's an instruction ("لا تخدم الاستلام بالفرع فقط", …). */
  instruction: string | null
  /** "Branch only" — no pickup point other than the branch. */
  branchOnly: boolean
  /** "تخدم مره كل N أيام" */
  everyNDays: number | null
}

const NO_SERVICE = /لا\s*تخدم/
const LIMITED = /تخدم\s*في\s*الأيام\s*المحددة/
const INTERVAL = /تخدم\s*مر[هة]\s*كل\s*(\d+)\s*أيام/
const BRANCH_ONLY = /^لا\s*تخدم\s*الاستلام\s*بالفرع\s*فقط$/

export function interpret(row: RemoteAreaRow): AreaInfo {
  const p = row.pickup
  const interval = p.match(INTERVAL)
  const isInstruction = NO_SERVICE.test(p) || LIMITED.test(p) || Boolean(interval)
  // "مترو المرج الجديدة (تخدم في الأيام المحددة فقط)" → place + limited flag
  const placeBeforeParen = p.match(/^([^()]+?)\s*\(\s*تخدم/)
  const limited = (LIMITED.test(p) || Boolean(interval)) && !NO_SERVICE.test(p)
  return {
    ...row,
    mode: limited ? 'limited' : 'no-delivery',
    pickupPoint: placeBeforeParen ? placeBeforeParen[1].trim() : !isInstruction && p ? p : null,
    instruction: isInstruction && !placeBeforeParen ? p : null,
    branchOnly: BRANCH_ONLY.test(p),
    everyNDays: interval ? Number(interval[1]) : null,
  }
}

export const AREAS: AreaInfo[] = REMOTE_AREAS.map(interpret)

/* ============================================================
 * 2. Normalisation
 * ============================================================ */

const CHAR_MAP: Record<string, string> = {
  أ: 'ا', إ: 'ا', آ: 'ا', ٱ: 'ا', ة: 'ه', ى: 'ي', ی: 'ي', ئ: 'ي', ؤ: 'و', ک: 'ك', چ: 'ج', پ: 'ب', ڤ: 'ف', گ: 'ك',
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
}

/** Arabic-aware normalisation: hamza/ta-marbuta/ya forms, Persian letters, Arabic-Indic digits, diacritics. */
export function normalize(input: string) {
  let s = input.toLowerCase().replace(/[ً-ٰٟـ]/g, '')
  s = s.replace(/[أإآٱةىیئؤکچپڤگ٠-٩]/g, (ch) => CHAR_MAP[ch] ?? ch)
  return s.replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim()
}

/** Words too generic to identify a place on their own (still used if the query is only these). */
const GENERIC = new Set(['قريه', 'قري', 'عزبه', 'عزب', 'نجع', 'نجوع', 'منطقه', 'مركز', 'مدينه', 'بندر', 'شارع', 'طريق', 'تابعه', 'بالكامل', 'كل', 'و', 'من', 'في', 'عند', 'ال'])

/** Strip the Arabic article and its common prefixed forms so "الكفاح" ≈ "كفاح" ≈ "بالكفاح". */
export function stem(token: string) {
  for (const pre of ['وال', 'بال', 'لل', 'ال']) {
    if (token.startsWith(pre) && token.length - pre.length >= 2) return token.slice(pre.length)
  }
  return token
}

const tokensOf = (s: string) => normalize(s).split(' ').filter(Boolean)

/* ============================================================
 * 3. Fuzzy token matching
 * ============================================================ */

/** Optimal-string-alignment distance (Damerau–Levenshtein with adjacent swaps), early-exit above `max`. */
function editDistance(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1
  const prev2 = new Array(b.length + 1).fill(0)
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    let rowMin = i
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1)
      cur[j] = v
      rowMin = Math.min(rowMin, v)
    }
    if (rowMin > max) return max + 1
    for (let j = 0; j <= b.length; j++) prev2[j] = prev[j]
    prev = cur
  }
  return prev[b.length]
}

type TokenHit = 'exact' | 'prefix' | 'typo' | null

/** How well a query token matches a row token (both already stemmed). */
function tokenHit(q: string, t: string, isLastQueryToken: boolean): TokenHit {
  if (q === t) return 'exact'
  // While typing, the last word may be incomplete.
  if (isLastQueryToken && q.length >= 2 && t.startsWith(q)) return 'prefix'
  if (q.length >= 4 && t.startsWith(q)) return 'prefix'
  const allowed = q.length >= 7 ? 2 : q.length >= 4 ? 1 : 0
  if (allowed && editDistance(q, t, allowed) <= allowed) return 'typo'
  return null
}

/* ============================================================
 * 4. Index & search
 * ============================================================ */

type Indexed = { info: AreaInfo; full: string; segments: string[]; tokens: string[] }

/** Split multi-area cells ("كيلو 7 - 11 - 17 القنطرة", "أ و ب", "(…)") into searchable segments. */
function segmentsOf(area: string) {
  return area
    .split(/\s[-–]\s|[،,/()\n]|\sو\s/)
    .map((s) => normalize(s))
    .filter((s) => s.length >= 2)
}

const INDEX: Indexed[] = AREAS.map((info) => {
  const tokens = [...new Set(tokensOf(info.area).map(stem))]
  return { info, full: normalize(info.area), segments: segmentsOf(info.area), tokens }
})

const stripGeneric = (s: string) =>
  s
    .split(' ')
    .map(stem)
    .filter((t) => !GENERIC.has(t))
    .join(' ')

export type MatchKind = 'exact' | 'strong' | 'fuzzy' | 'partial'
export type AreaMatch = { info: AreaInfo; kind: MatchKind; score: number }

export type SearchResult = {
  query: string
  /** 'not-served' only on exact/strong matches; 'unsure' when we only have near spellings. */
  verdict: 'empty' | 'served' | 'not-served' | 'unsure'
  matches: AreaMatch[]
  /** Remote areas whose pickup point is the searched place (so the place itself is served). */
  pickupFor: AreaInfo[]
}

export function searchAreas(rawQuery: string, limit = 30): SearchResult {
  const qn = normalize(rawQuery)
  if (qn.replace(/\s/g, '').length < 2) return { query: rawQuery, verdict: 'empty', matches: [], pickupFor: [] }

  const qCore = stripGeneric(qn)
  const allQTokens = qn.split(' ').map(stem)
  const meaningful = allQTokens.filter((t) => !GENERIC.has(t))
  const qTokens = meaningful.length ? meaningful : allQTokens

  // Places used as pickup points are served (that's where customers collect from).
  // Match when the pickup place STARTS with the query words ("ابو سمبل" → "ابو سمبل السياحي"),
  // not when they merely appear later ("سليم" must not match "ساحل سليم").
  const pickupFor = AREAS.filter((a) => {
    if (!a.pickupPoint || qCore.length < 2) return false
    const pt = tokensOf(a.pickupPoint).map(stem).filter((t) => !GENERIC.has(t))
    return pt.length >= qTokens.length && qTokens.every((q, i) => pt[i] === q)
  })
  const isPickupTown = pickupFor.length > 0

  const matches: AreaMatch[] = []
  for (const row of INDEX) {
    // Exact: whole cell, or one of its segments, equals the query (ignoring the article and generic words).
    // A segment hit on a served pickup town ("اطسا" in "جبر - اطسا") is the parent place, not the area.
    const fullHit = row.full === qn || (qCore.length >= 2 && stripGeneric(row.full) === qCore)
    const segmentHit = row.segments.some((seg) => seg === qn || (qCore.length >= 2 && stripGeneric(seg) === qCore))
    if (fullHit || (segmentHit && !isPickupTown)) {
      matches.push({ info: row.info, kind: 'exact', score: 1000 - row.full.length })
      continue
    }
    if (segmentHit) {
      matches.push({ info: row.info, kind: 'strong', score: 700 - row.full.length * 0.1 })
      continue
    }

    // Token-by-token: every meaningful query word must hit some word of the area.
    let total = 0
    let worst = 'exact' as TokenHit
    let ok = true
    qTokens.forEach((q, i) => {
      if (!ok) return
      const last = i === qTokens.length - 1
      let best: TokenHit = null
      for (const t of row.tokens) {
        const h = tokenHit(q, t, last)
        if (h === 'exact') {
          best = 'exact'
          break
        }
        if (h === 'prefix' && best !== 'prefix') best = 'prefix'
        else if (h === 'typo' && !best) best = 'typo'
      }
      if (!best) ok = false
      else {
        total += best === 'exact' ? 3 : best === 'prefix' ? 2 : 1
        if (best === 'typo' || (best === 'prefix' && worst === 'exact')) worst = best
      }
    })
    if (ok) {
      const kind: MatchKind = worst === 'typo' ? 'fuzzy' : 'strong'
      // Prefer matches covering more of the area's words (more specific) and shorter names.
      const coverage = qTokens.length / Math.max(row.tokens.length, 1)
      matches.push({ info: row.info, kind, score: (kind === 'strong' ? 600 : 300) + total * 20 + coverage * 50 - row.full.length * 0.1 })
      continue
    }

    // Reverse containment: the query has extra words ("العاصمه الاداريه الجديده") but contains the whole area name.
    const rowCore = row.tokens.filter((t) => !GENERIC.has(t))
    if (rowCore.length && qTokens.length > rowCore.length && rowCore.every((t) => qTokens.includes(t))) {
      matches.push({ info: row.info, kind: 'strong', score: 550 - row.full.length * 0.1 })
      continue
    }

    // Plain substring as a last resort (e.g. part of a long word).
    if (qn.length >= 3 && row.full.includes(qn)) matches.push({ info: row.info, kind: 'partial', score: 100 - row.full.length * 0.1 })
  }

  matches.sort((a, b) => b.score - a.score)

  // Only an exact name match proves "not served". A word that merely appears inside another
  // area's cell ("القنطرة" in "كيلو 7 - 11 - 17 القنطرة") or a near spelling is a suggestion.
  // A pickup town is served even if villages "belonging" to it are listed.
  const exact = matches.filter((m) => m.kind === 'exact')
  const verdict: SearchResult['verdict'] = exact.length ? 'not-served' : isPickupTown ? 'served' : matches.length ? 'unsure' : 'served'
  // With an exact hit, keep only closely related names (no far spellings like "سليم باشا" for "السلوم").
  const shown = exact.length ? [...exact, ...matches.filter((m) => m.kind === 'strong').slice(0, 5)] : matches
  return { query: rawQuery, verdict, matches: shown.slice(0, limit), pickupFor }
}

/* ============================================================
 * 5. Days helpers
 * ============================================================ */

export const WEEK: DayKey[] = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri']

/** Today's day key in Egypt time, for the "is it a serving day today?" hint. */
export function todayInEgypt(now = new Date()): DayKey {
  const name = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'Africa/Cairo' }).format(now).toLowerCase()
  return name.slice(0, 3) as DayKey
}

export const BRANCHES = Object.keys(BRANCH_NAMES)
