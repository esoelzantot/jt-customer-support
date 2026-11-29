import { AREAS, normalize, searchAreas } from '../src/features/coverage/areaSearch.ts'

type Case = [query: string, verdict: string, mustInclude?: string]
const cases: Case[] = [
  ['توشكي', 'not-served', 'توشكي'],
  ['توشكى', 'not-served', 'توشكي'], // ى vs ي
  ['توشكا', 'unsure', 'توشكي'], // typo → suggestion
  ['توشك', 'unsure', 'توشكي'], // still typing
  ['كفاح', 'not-served', 'الكفاح'], // article optional
  ['الكفاح', 'not-served', 'الكفاح'],
  ['سيوة', 'not-served', 'سيوه'], // ة vs ه
  ['السلوم', 'not-served', 'السلوم'],
  ['سيدي براني', 'not-served', 'سيدى برانى'],
  ['بئر 7', 'not-served', 'بئر 7'],
  ['بير 7', 'not-served', 'بئر 7'],
  ['قرية 3', 'not-served', 'قريه ٣'], // Arabic-Indic digit + generic word
  ['العاصمة الإدارية', 'not-served', 'العاصمه الاداريه'], // hamza + ة
  ['العاصمه الاداريه الجديده', 'unsure'],
  ['عيون موسى', 'not-served', 'عيون موسى'],
  ['القنطرة', 'unsure'], // only appears inside another cell
  ['اطسا', 'served'], // a pickup point, served
  ['مصر الجديدة', 'served'],
  ['المعادي', 'served'],
  ['xyz', 'served'],
  ['ابو سمبل', 'served'], // pickup point for توشكي
  ['أبو سمبل السياحي', 'served'],
  ['جبر اطسا', 'not-served', 'جبر - اطسا'],
  ['جبر', 'not-served', 'جبر - اطسا'],
  ['مدينة المنيا', 'served'], // pickup point
  ['سليم', 'unsure'],
  ['الطور', 'not-served', 'الطور'],
  ['مطار سوهاج', 'not-served', 'مطار سوهاج'],
  ['كمين العجيزي', 'not-served'], // segment of a multi-area cell
  ['عطف حيدر', 'not-served', 'عطف حيدر'],
]

let fail = 0 // run: npm run test:search
for (const [q, verdict, must] of cases) {
  const r = searchAreas(q)
  const names = r.matches.slice(0, 5).map((m) => `${m.info.area} [${m.kind}]`)
  const hasMust = !must || r.matches.some((m) => normalize(m.info.area).includes(normalize(must)))
  const ok = r.verdict === verdict && hasMust
  if (!ok) fail++
  console.log(`${ok ? 'PASS' : 'FAIL'}  "${q}" → ${r.verdict} (${r.matches.length})${r.pickupFor.length ? ` · pickup point for ${r.pickupFor.length}` : ''}  ${names.join(' | ')}`)
}
console.log(`\n${cases.length - fail}/${cases.length} passed · areas indexed: ${AREAS.length}`)
const modes = AREAS.reduce<Record<string, number>>((m, a) => ((m[a.mode] = (m[a.mode] ?? 0) + 1), m), {})
console.log('modes:', modes, '| branch-only:', AREAS.filter((a) => a.branchOnly).length, '| every-N:', AREAS.filter((a) => a.everyNDays).length)
const t0 = performance.now()
for (let i = 0; i < 200; i++) searchAreas(['توشكي', 'الكفاح', 'قرية 3', 'xyz', 'ابو'][i % 5])
console.log(`avg search: ${((performance.now() - t0) / 200).toFixed(2)} ms`)

process.exit(fail ? 1 : 0)

