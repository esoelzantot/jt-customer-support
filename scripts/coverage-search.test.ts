/** Coverage search behaviour:  npm run test:search */
import { createCoverageIndex, groupByPlace, type Verdict } from '../src/features/coverage/areaSearch.ts'
import { interpret } from '../src/features/coverage/interpret.ts'
import { REMOTE_AREAS } from '../src/features/coverage/remoteAreas.ts'
import { normalize } from '../src/features/coverage/text.ts'

const index = createCoverageIndex(REMOTE_AREAS)

/** [query, verdict, text the FIRST match must contain, extra check] */
type Case = [query: string, verdict: Verdict, first?: string, branch?: string]
const CASES: Record<string, Case[]> = {
  'spelling forms': [
    ['توشكي', 'not-served', 'توشكي'], ['توشكى', 'not-served', 'توشكي'], ['سيوة', 'not-served', 'سيوه'], ['سيدي براني', 'not-served', 'سيدى برانى'],
    ['العاصمة الإدارية', 'not-served', 'العاصمه الاداريه'], ['كفاح', 'not-served', 'الكفاح'], ['بير 7', 'not-served', 'بئر 7'], ['قرية 3', 'not-served', 'قريه'],
    ['عيون موسى', 'not-served', 'عيون موسى'], ['مطار سوهاج', 'not-served', 'مطار سوهاج'],
  ],
  'spacing': [['سيدىبرانى', 'not-served', 'سيدى برانى'], ['العاصمهالاداريه', 'not-served', 'العاصمه الاداريه'], ['قريه8', 'not-served', 'قريه8']],
  'typos and half-typed words': [
    ['توشكا', 'unsure', 'توشكي'], ['توشك', 'partial', 'توشكي'], ['اسللوم', 'unsure', 'السلوم'], ['انلهضة', 'unsure', 'النهضة'], ['العاصمه الاداريه الجديده', 'unsure', 'العاصمه الاداريه'],
  ],
  'typed in Latin letters': [['j,a;d', 'not-served', 'توشكي'], ['toshka', 'unsure', 'توشكي'], ['Siwa', 'unsure', 'سيوه'], ['El Salloum', 'unsure', 'السلوم'], ['xyz', 'latin'], ['maadi', 'latin']],
  'name + where it is': [
    ['توشكي اسوان', 'not-served', 'توشكي', 'AS-Aswan DC'], ['توشكي العجمي', 'not-served', 'توشكي', 'AL-Agamy BR'], ['الكفاح البحيرة', 'not-served', 'الكفاح', 'BE-Etay Elbaroud BR'],
    ['الكفاح طنطا', 'unsure', 'الكفاح'], ['جبر اطسا', 'not-served', 'جبر - اطسا'],
  ],
  'towns are served, their villages are not': [
    ['اطسا', 'served'], ['مدينة المنيا', 'served'], ['ابو سمبل', 'served'], ['دمياط', 'served'], ['سوهاج', 'served'], ['المنصورة', 'served'], ['العاشر من رمضان', 'served'],
  ],
  'same name as a big town': [
    ['بورسعيد', 'ambiguous', 'بورسعيد', 'AS-Kharga BR'], ['الشروق', 'ambiguous', 'الشروق'], ['بورسعيد الخارجة', 'not-served', 'بورسعيد', 'AS-Kharga BR'],
    ['السلام', 'served'], ['دهب', 'not-served', 'دهب'], ['الطور', 'not-served', 'الطور'],
  ],
  'cells with several names': [['كمين العجيزي', 'not-served', 'كمين العجيزي'], ['القنطرة', 'partial', 'القنطر'], ['جبر', 'not-served', 'جبر - اطسا'], ['عطف حيدر', 'not-served', 'عطف حيدر']],
  'half a name is never "served"': [['فاح', 'partial'], ['ابو', 'partial'], ['عزبة', 'partial'], ['طريق', 'partial'], ['يد', 'partial'], ['نهض', 'partial']],
  'a whole governorate is not one place': [['البحيرة', 'region'], ['الوادي الجديد', 'region'], ['فرع الخارجة', 'region'], ['محافظة اسوان', 'region'], ['الغربية', 'region']],
  'not in the list': [['مصر الجديدة', 'served'], ['المعادي', 'served'], ['مدينة نصر', 'served'], ['الزمالك', 'served'], ['', 'empty'], ['ا', 'empty']],
}

let failed = 0
let count = 0
const check = (ok: boolean, label: string) => {
  count++
  if (!ok) failed++
  if (!ok) console.log(`  FAIL ${label}`)
}

for (const [group, cases] of Object.entries(CASES)) {
  const before = failed
  for (const [q, verdict, first, branch] of cases) {
    const r = index.search(q)
    const m = r.matches[0]
    const ok = r.verdict === verdict && (!first || (m && normalize(m.info.area).includes(normalize(first)))) && (!branch || m.info.branch === branch)
    check(Boolean(ok), `"${q}" → ${r.verdict}, expected ${verdict} ${first ?? ''} · got ${r.matches.slice(0, 3).map((x) => `${x.info.area} [${x.kind} ${x.info.branch}]`).join(' | ')}`)
  }
  console.log(`${failed === before ? 'PASS' : 'FAIL'}  ${group} (${cases.length})`)
}

// Whatever is typed, every area whose name contains it is listed, and the marked letters are the typed ones.
const flat = (s: string) => normalize(s).replace(/ /g, '')
for (const q of ['كفا', 'فاح', 'الكفاح', 'ابو', 'نور', 'عزبة', 'قرية', 'منشاة', 'بحر', 'كيلو', 'طريق', 'سلام', 'يد', 'حي', 'الصحراوي', 'جديد', 'عزبه ابو', 'أبو']) {
  const { containing } = index.search(q)
  const rows = new Set(containing.map((c) => c.info.row))
  const missing = index.areas.filter((a) => normalize(a.area).includes(normalize(q)) && !rows.has(a.row))
  check(missing.length === 0, `"${q}" misses ${missing.length}: ${missing.slice(0, 3).map((a) => a.area).join(' | ')}`)
  const wrong = containing.filter((c) => !c.ranges.length || (!q.includes(' ') && !c.ranges.some(([a, b]) => flat(q).includes(flat(c.info.area.slice(a, b)).replace(/^ال/, '')) || flat(c.info.area.slice(a, b)).includes(flat(q).replace(/^ال/, '')))))
  check(wrong.length === 0, `"${q}" highlights wrong letters: ${wrong.slice(0, 3).map((c) => `${c.info.area} ${JSON.stringify(c.ranges)}`).join(' | ')}`)
}
check(!index.search('قرية 1').containing.some((c) => /1\d/.test(normalize(c.info.area)) && !/(^| )1( |$)/.test(normalize(c.info.area))), 'قرية 1 must not list قرية 13')
check(index.search('الجديدة النهضة').containing.every((c) => /نهض/.test(normalize(c.info.area))), 'every typed word counts')
check(index.search('عزبه ابو').containing.every((c) => /عزب/.test(normalize(c.info.area))), 'عزبه ابو must not list every ابو')
check(index.search('كفر الشيخ').containing.length === 0, 'كفر الشيخ must not list every كفر under its branch')
check(index.search('البحيرة').within.length > 0, 'البحيرة lists the areas under its branches')

// A location in the query must rule out the namesakes elsewhere.
check(index.search('توشكي اسوان').matches.filter((m) => m.kind === 'exact').length === 1, 'توشكي اسوان keeps only Aswan')
check(index.search('اطسا').pickupFor.length > 40, 'اطسا is a pickup point for its villages')
// Clicking any listed name must bring that very row up as a full answer.
const lost = index.areas.filter((a) => !index.search(a.area, 60).matches.some((m) => m.kind === 'exact' && m.info.row === a.row))
check(lost.length === 0, `rows not found by their own name: ${lost.map((a) => a.row + ' ' + a.area).slice(0, 8).join(' | ')}`)
// Column D wording.
const read = (pickup: string, days: never[] = []) => interpret({ row: 1, agency: '', branch: '', area: 'x', pickup, days })
const WORDING: [string, Partial<ReturnType<typeof read>>][] = [
  ['لا تخدم الاستلام بالفرع فقط', { mode: 'no-delivery', branchOnly: true, pickupPoint: null }],
  ['اطسا', { mode: 'no-delivery', pickupPoint: 'اطسا', instruction: null }],
  ['تخدم مره كل 3 أيام', { mode: 'limited', everyNDays: 3, pickupPoint: null }],
  ['تخدم في الايام المحدده فقط', { mode: 'limited', pickupPoint: null }],
  ['محافظة مطروح كاملة تخدم كل 48 ساعه', { mode: 'limited', everyNDays: 2 }],
  ['منطقه البصالي تخدم مرتين اسبوعيا او الاستلام في مركز كوم امبو نفسه يوميا', { mode: 'limited', timesPerWeek: 2, pickupPoint: 'مركز كوم امبو نفسه' }],
  ['منطقه اقليت تخدم 3 مرات اسبوعيا او الاستلام في مركز كوم امبو نفسه يوميا', { mode: 'limited', timesPerWeek: 3 }],
  ['تخدم مره واخده في الاسبوع', { mode: 'limited', timesPerWeek: 1 }],
  ['غير مخدومه و الاستلام في موط', { mode: 'no-delivery', pickupPoint: 'موط' }],
  ['مترو المرج الجديدة (تخدم في الأيام المحددة فقط)', { mode: 'limited', pickupPoint: 'مترو المرج الجديدة' }],
  ['الطريق الدولى أقرب مكان للأستلام دمياط الجديده أو كفر البطيخ', { mode: 'no-delivery', pickupPoint: 'دمياط الجديده أو كفر البطيخ' }],
  ['لا تخدم من الداخل، الاستلام عند اول الشادر عند كافيتريا أبو دومة', { mode: 'no-delivery', pickupPoint: 'اول الشادر عند كافيتريا أبو دومة' }],
]
for (const [text, want] of WORDING) {
  const got = read(text)
  for (const [k, v] of Object.entries(want)) check(got[k as keyof typeof got] === v, `"${text}" ${k}: ${JSON.stringify(got[k as keyof typeof got])}, expected ${JSON.stringify(v)}`)
}
check(groupByPlace(index.search('عطف حيدر').matches.filter((m) => m.kind === 'exact').map((m) => m.info)).length === 1, 'عطف حيدر: 4 lines, one place')

const t0 = performance.now()
const qs = ['توشكي', 'الكفاح', 'قرية 3', 'toshka', 'ابو', 'العاصمهالاداريه الجديده']
for (let i = 0; i < 120; i++) index.search(qs[i % qs.length])
console.log(`\n${count - failed}/${count} checks passed · ${index.areas.length} areas · ${((performance.now() - t0) / 120).toFixed(1)} ms per search · limited: ${index.areas.filter((a) => a.mode === 'limited').length}`)
process.exit(failed ? 1 : 0)
