import { isNumber, normalize, stem } from './text.ts'

/** [from, to) in the ORIGINAL cell text, so the UI can highlight it. */
export type Range = [from: number, to: number]
export type Containment = { score: number; ranges: Range[] }

type Word = { text: string; stem: string; /** Original index of each letter. */ at: number[] }
export type Letters = { words: Word[]; flat: string; at: number[]; /** Where words begin in `flat`. */ starts: Set<number> }

/** Splits a cell the way normalize() does, remembering where every letter came from. */
export function lettersOf(original: string): Letters {
  const words: Word[] = []
  let open = false
  for (let i = 0; i < original.length; i++) {
    const c = normalize(original[i])
    if (!c) {
      // Diacritics, tatweel and invisible marks vanish; anything else ends the word.
      if (!/[\p{M}\u0640\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/u.test(original[i])) open = false
      continue
    }
    const word = words[words.length - 1]
    if (open && word && isNumber(word.text) === isNumber(c)) {
      word.text += c
      for (let k = 0; k < c.length; k++) word.at.push(i)
    } else words.push({ text: c, stem: '', at: Array.from(c, () => i) })
    open = true
  }
  const starts = new Set<number>()
  let length = 0
  for (const w of words) {
    w.stem = stem(w.text)
    starts.add(length)
    length += w.text.length
  }
  return { words, flat: words.map((w) => w.text).join(''), at: words.flatMap((w) => w.at), starts }
}

export type Needle = {
  tokens: string[]
  flat: string
  /** Offsets in `flat` where the query itself has a space. */
  breaks: Set<number>
}

export function needleOf(normalized: string): Needle {
  const tokens = normalized.split(' ').filter(Boolean)
  const breaks = new Set<number>()
  let length = 0
  for (const t of tokens) {
    breaks.add(length)
    length += t.length
  }
  return { tokens, flat: tokens.join(''), breaks }
}

const span = (at: number[], from: number, length: number): Range => [at[from], at[from + length - 1] + 1]

/** The query as one run of letters: "كفا" in "الكفاح", "العاصمهالاداريه" in "العاصمه الاداريه". */
function findPhrase(q: Needle, cell: Letters): Containment | null {
  let best: Containment | null = null
  for (let p = cell.flat.indexOf(q.flat); p !== -1; p = cell.flat.indexOf(q.flat, p + 1)) {
    const end = p + q.flat.length
    const startsWord = cell.starts.has(p)
    const endsWord = end === cell.flat.length || cell.starts.has(end)
    // "قرية 1" is not inside "قرية 13".
    if ((isNumber(q.flat[0]) && !startsWord) || (isNumber(q.flat[q.flat.length - 1]) && !endsWord)) continue
    // Letters may only run across two words if the query has the space too, or is clearly two words typed as one.
    let joins = 0
    for (let k = 1; k < q.flat.length; k++) if (cell.starts.has(p + k) !== q.breaks.has(k)) joins++
    if (joins && !(startsWord && q.flat.length >= 5)) continue
    const score = 1000 + (p === 0 ? 200 : 0) + (startsWord ? 120 : 0) + (endsWord ? 60 : 0) - joins * 20
    if (!best || score > best.score) best = { score, ranges: [span(cell.at, p, q.flat.length)] }
  }
  return best
}

/** Openers of countless names: matching only these says nothing ("عزبة ابو" is not every "ابو …"). */
const OPENERS = new Set(['ابو', 'ام', 'عبد', 'بني', 'سيدي'])

/**
 * Does the cell contain what was typed? Words may come in any order, with or without "ال", and may name the
 * place it belongs to ("الكفاح البحيرة"); every typed word has to be accounted for.
 * `skip`: words like "قرية" that may be missing from the cell.
 */
export function contains(q: Needle, cell: Letters, context: Set<string>, skip: (token: string) => boolean): Containment | null {
  const phrase = findPhrase(q, cell)
  if (phrase) return phrase

  const ranges: Range[] = []
  let score = 600
  let found = 0
  let skipped = false
  for (const token of q.tokens) {
    const bare = stem(token)
    let hit = 0
    let range: Range | null = null
    for (const w of cell.words) {
      const at = isNumber(token) || isNumber(w.text) ? (w.text === token ? 0 : -1) : w.text.indexOf(token)
      const value = w.stem === bare ? 100 : at === 0 ? 80 : at > 0 && token.length >= 2 ? 40 : 0
      if (value <= hit) continue
      hit = value
      range = w.stem === bare ? span(w.at, 0, w.text.length) : span(w.at, at, token.length)
    }
    if (range) {
      ranges.push(range)
      score += hit
      if (!skip(token) && !OPENERS.has(token)) found++
    } else if (context.has(bare)) score -= 40
    else if (skip(token)) {
      score -= 60
      skipped = true
    } else return null
  }
  return found || (ranges.length === q.tokens.length && !skipped) ? { score, ranges: ranges.sort((a, b) => a[0] - b[0]) } : null
}
