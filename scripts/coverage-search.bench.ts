/**
 * Measures the coverage search on the whole list, not just hand-picked cases:  npm run bench:search
 *  - recall: every area name, rewritten the way people really type it, should still surface that area
 *  - false alarms: well-known places that are NOT in the list should come back as "served"
 */
import { normalize } from '../src/features/coverage/text.ts'
import { createCoverageIndex } from '../src/features/coverage/areaSearch.ts'
import { REMOTE_AREAS } from '../src/features/coverage/remoteAreas.ts'

const index = createCoverageIndex(REMOTE_AREAS)
const names = [...new Set(index.areas.map((a) => a.area))].filter((n) => n.length <= 30)

/** Deterministic pseudo-random so runs are comparable. */
let seed = 7
const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n

const SOUND: Record<string, string> = { ط: 'ت', ص: 'س', ض: 'د', ظ: 'ز', ذ: 'ز', ق: 'ك', ث: 'س' }
const longestWord = (words: string[]) => words.reduce((best, w, i) => (w.length > words[best].length ? i : best), 0)
const editWord = (s: string, f: (w: string) => string) => {
  const words = s.split(' ')
  const i = longestWord(words)
  words[i] = f(words[i])
  return words.join(' ')
}

const VARIANTS: Record<string, (s: string) => string | null> = {
  'as written': (s) => s,
  'ه/ة · ى/ي': (s) => s.replace(/ه(?=\s|$)/g, 'ة').replace(/ي(?=\s|$)/g, 'ى'),
  'without "ال"': (s) => s.replace(/(^|\s)ال(?=\S{3})/g, '$1'),
  'words joined': (s) => (/^\S+ \S+$/.test(s) ? s.replace(' ', '') : null),
  'sound-alike letter': (s) => {
    const out = s.replace(/[طصضظذقث]/, (c) => SOUND[c])
    return out === s ? null : out
  },
  'letter missing': (s) => (longestOf(s) >= 5 ? editWord(s, (w) => { const i = 1 + rnd(w.length - 2); return w.slice(0, i) + w.slice(i + 1) }) : null),
  'letters swapped': (s) => (longestOf(s) >= 5 ? editWord(s, (w) => { const i = 1 + rnd(w.length - 3); return w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2) }) : null),
}
function longestOf(s: string) {
  return Math.max(...s.split(' ').map((w) => w.length))
}

console.log(`${names.length} names`)
for (const [label, f] of Object.entries(VARIANTS)) {
  let n = 0
  let top = 0
  let top5 = 0
  const missed: string[] = []
  for (const name of names) {
    const q = f(name)
    if (!q) continue
    n++
    const want = normalize(name)
    const found = index.search(q).matches.map((m) => normalize(m.info.area))
    if (found[0] === want) top++
    if (found.slice(0, 5).includes(want)) top5++
    else missed.push(`${q}→${name}`)
  }
  console.log(`${label.padEnd(20)} n=${String(n).padEnd(4)} first: ${((top / n) * 100).toFixed(1)}%  top5: ${((top5 / n) * 100).toFixed(1)}%  ${missed.slice(0, 4).join(' | ')}`)
}

/** Big, unmistakably served places (none is an area in the list). */
export const SERVED = [
  'مصر الجديدة', 'مدينة نصر', 'المعادي', 'الزمالك', 'المهندسين', 'الدقي', 'العجوزة', 'شبرا', 'حلوان', 'المقطم', 'التجمع الخامس', 'الرحاب', 'مدينتي',
  'الشروق', 'عين شمس', 'المطرية', 'حدائق القبة', 'العباسية', 'وسط البلد', 'السيدة زينب', 'فيصل', 'الهرم', 'امبابة', 'بولاق الدكرور', 'اكتوبر', 'الشيخ زايد',
  'حدائق الاهرام', 'سموحة', 'سيدي جابر', 'سيدي بشر', 'المنتزه', 'محرم بك', 'ميامي', 'المنصورة', 'طنطا', 'المحلة الكبرى', 'الزقازيق', 'بنها', 'شبين الكوم',
  'دمنهور', 'كفر الزيات', 'ميت غمر', 'بلبيس', 'العاشر من رمضان', 'منوف', 'قويسنا', 'زفتى', 'السنبلاوين', 'اسيوط', 'سوهاج', 'قنا', 'الاقصر', 'اسوان',
  'المنيا', 'بني سويف', 'الفيوم', 'الغردقة', 'شرم الشيخ', 'دهب', 'السويس', 'الاسماعيلية', 'بورسعيد', 'دمياط', 'راس البر', 'كفر الشيخ', 'دسوق', 'رشيد',
]
const alarms = SERVED.map((q) => ({ q, r: index.search(q) })).filter(({ r }) => r.verdict !== 'served')
console.log(`\nserved places: ${SERVED.length - alarms.length}/${SERVED.length} answered "served"`)
for (const { q, r } of alarms) console.log(`  ${q} → ${r.verdict}: ${r.matches.slice(0, 3).map((m) => `${m.info.area} [${m.kind}]`).join(' | ')}`)
