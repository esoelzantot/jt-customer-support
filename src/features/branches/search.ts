import { fromEnglishKeyboard, hasArabic, normalize, slack, soundOfArabic, soundOfLatin, spellingDistance, stem } from '../coverage/text.ts'
import { arabicName, governorateOf, otherNames, splitCode } from './names.ts'
import type { BranchInfo } from './types.ts'

export type BranchHit = { branch: BranchInfo; score: number; by: 'name' | 'governorate' | 'address' }

/** Words that describe a branch without naming one. */
const FILLER = new Set(['فرع', 'فروع', 'توزيع', 'branch', 'br', 'dc'])
const wordsOf = (s: string) => normalize(s).split(' ').filter((w) => w && !FILLER.has(w)).map(stem)

/** 100 = the same name … 0 = nothing in common. */
function closeness(q: string[], name: string[]) {
  const a = q.join('')
  const b = name.join('')
  if (!a || !b) return 0
  if (a === b) return 100
  if (b.startsWith(a)) return 85
  if (q.every((w) => name.some((n) => n.startsWith(w)))) return 75
  if (a.length > 2 && b.includes(a)) return 60
  const d = spellingDistance(a, b, slack(a.length))
  return d === Infinity ? 0 : 55 - d * 5
}

export function searchBranches(list: BranchInfo[], query: string): BranchHit[] {
  const run = (text: string) => {
    const q = wordsOf(text)
    if (!q.length) return []
    const latin = !hasArabic(text)
    const sound = latin && text.length > 2 ? soundOfLatin(q.join(' ')) : ''
    const hits: BranchHit[] = []
    for (const branch of list) {
      const { code } = branch
      const ar = arabicName(code)
      const { zone, place } = splitCode(code)
      const names = [ar, ...otherNames(code), place, `${zone} ${place}`]
      let name = Math.max(...names.map((n) => closeness(q, wordsOf(n))))
      if (sound && name < 50 && [soundOfArabic(ar), soundOfLatin(place)].includes(sound)) name = 55
      const governorate = closeness(q, wordsOf(governorateOf(code) ?? ''))
      const inAddress = q.join('').length > 2 && q.every((w) => normalize(branch.address).includes(w))
      // "القاهرة" is the governorate before it is the start of "القاهرة الجديدة".
      if (governorate === 100 && name < 100) hits.push({ branch, score: 90, by: 'governorate' })
      else if (name >= 60) hits.push({ branch, score: name, by: 'name' })
      else if (governorate >= 75) hits.push({ branch, score: 58, by: 'governorate' })
      else if (inAddress) hits.push({ branch, score: 57, by: 'address' })
      else if (name) hits.push({ branch, score: name, by: 'name' })
    }
    hits.sort((x, y) => y.score - x.score)
    // Guesses about misspelling only matter when nothing really matched.
    return hits[0]?.score > 55 ? hits.filter((h) => h.score > 55) : hits
  }
  const hits = run(query)
  return hits.length || hasArabic(query) ? hits : run(fromEnglishKeyboard(query))
}

/** The one branch the query clearly means, if there is one. */
export function clearWinner(hits: BranchHit[]) {
  if (hits.length === 1) return hits[0].branch
  return hits.length && hits[0].score >= 75 && hits[0].score > hits[1].score ? hits[0].branch : null
}
