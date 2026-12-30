/** Branch sheet import, working hours and branch search:  npm run test:branches   (people below are made up) */
import { linkAreas, parseAreaSheet } from '../src/features/branches/areas.ts'
import { branchProblems, fromBranchForm, gapsOf, openIssues, toBranchForm } from '../src/features/branches/branchForm.ts'
import { parseHours } from '../src/features/branches/hours.ts'
import { isNamed } from '../src/features/branches/names.ts'
import { buildWorld } from '../src/features/areas/layout.ts'
import { answer, createPlaceIndex } from '../src/features/areas/placeSearch.ts'
import { dropRecord, putRecord, recordOf } from '../src/features/branches/records.ts'
import { clearWinner, searchBranches } from '../src/features/branches/search.ts'
import { parseBranchSheet } from '../src/features/branches/sheet.ts'
import { SHIPPED_BRANCHES } from '../src/features/branches/shipped.ts'

let failed = 0
let count = 0
const eq = (got: unknown, want: unknown, label: string) => {
  count++
  if (JSON.stringify(got) === JSON.stringify(want)) return
  failed++
  console.log(`FAIL ${label}\n   got  ${JSON.stringify(got)}\n   want ${JSON.stringify(want)}`)
}

for (const [text, want] of [
  ['9:30am : 5:30 PM', [570, 1050]],
  ['8:00 AM : 12:00 AM', [480, 1440]],
  ['9 AM To 12 AM', [540, 1440]],
  ['from 8.30 am to 11 pm ', [510, 1380]],
  ['7:30 am :10:00 PM', [450, 1320]],
  ['9:00 TO 18:00 ', [540, 1080]],
  ['', null],
  ['24 hours', null],
  ['5 pm to 9 am', null],
] as const) eq(parseHours(text), want, `hours "${text}"`)

const HEAD = ['Area', 'BR Name', 'BR MNG Name', 'BR MNG ID', 'BR MNG Phone Number', 'BR MNG Email', 'Operation SPV Name', ' Operation SPV ID', ' Operation SPV Phone Number', ' Operation SPV Email', ' BR Google Address Location', 'BR Address Location', 'Branch working hours']
const MAP = 'https://maps.app.goo.gl/abc'
const p = parseBranchSheet([
  HEAD,
  ['South AG', 'AS-Asyut DC', '@Test ,One', '00000001', '01000000001 - 01000000002', ' one@jtexpress-eg.com', '@Test Two', '00000002', '01000000003', 'two@other.com', 'https://www.google.com/maps/@27.1,31.1,399m', 'اسيوط - فريال - ابراج الموالح - برج 5', '9:30am : 5:30 PM'],
  ['South AG', 'AS-Kharga BR', '@Test Three', '00000003', '01000000004', '@Test Three', '', '', '', '', MAP, 'منطقه فريال - ابراج الموالج- برج 5', 'always'],
  ['South AG', 'XX-Nowhere BR', '', '', '', '', '', '', '', '', 'javascript:alert(1)', '', ''],
  ['Project', 'Drop point MNG', '@Test Four', '00000004', '01000000005', '', '', '', '', '', MAP, 'مسطرد', '9:00 TO 17:00'],
  ['Project', 'Project SPV', '@Test Five', '00000005', '01000000006', '', '', '', '', '', MAP, 'مسطرد', '9:00 TO 17:00'],
])
if (!p.ok) throw new Error('not parsed')
eq(p.info.map((b) => [b.code, b.hours, b.check ?? null, b.map !== '']), [['AS-Asyut DC', [570, 1050], ['map'], true], ['AS-Kharga BR', null, ['address'], true], ['XX-Nowhere BR', null, null, false], ['Drop points', [540, 1020], null, true]], 'rows, doubtful fields, unsafe link dropped')
eq(p.staff['AS-Asyut DC'][0], { role: 'manager', name: 'Test One', id: '00000001', phones: ['01000000001', '01000000002'], email: 'one@jtexpress-eg.com' }, 'person')
eq([p.staff['AS-Kharga BR'].map((x) => x.email), p.staff['Drop points'].map((x) => x.role)], [[''], ['Drop point MNG', 'Project SPV']], 'a name is not an email; management rows are grouped')
eq(p.issues.map((i) => `${i.branch}:${i.code}`).sort(), ['AS-Asyut DC:map-no-pin', 'AS-Asyut DC:other-domain', 'AS-Kharga BR:bad-email', 'AS-Kharga BR:bad-hours', 'AS-Kharga BR:no-supervisor', 'AS-Kharga BR:same-address', 'XX-Nowhere BR:bad-map', 'XX-Nowhere BR:new-branch', 'XX-Nowhere BR:no-address', 'XX-Nowhere BR:no-hours', 'XX-Nowhere BR:no-manager', 'XX-Nowhere BR:no-supervisor'], 'issues')
// Editing in the dashboard
const asyut = recordOf(p, 'AS-Asyut DC')!
for (const b of p.info) {
  const r = recordOf(p, b.code)!
  eq(fromBranchForm(toBranchForm(r), r), { info: { ...r.info, edited: true }, people: r.people }, `${b.code}: opening and saving changes nothing`)
}
const midnight = { info: { ...asyut.info, hours: [480, 1440] as [number, number] }, people: [] }
eq(fromBranchForm(toBranchForm(midnight), midnight).info.hours, [480, 1440], 'closing at midnight survives editing')
const form = toBranchForm(asyut)
const saved = fromBranchForm({ ...form, map: MAP, open: '', close: '', people: [{ ...form.people[0], phones: '٠١٠٠٠٠٠٠٠٠٩، 0100 000 0008' }, { ...form.people[1], name: '', id: '', phones: '', email: '' }] }, asyut)
eq([saved.info.check ?? null, saved.info.hours, saved.people.map((x) => x.phones)], [null, null, [['01000000009', '01000000008']]], 'a new link clears the doubt; emptied supervisor goes; phones are cleaned')
eq(gapsOf(saved.info, saved.people), ['no-supervisor', 'no-hours'], 'gaps after editing')
eq(fromBranchForm({ ...form, confirmed: ['map'] }, asyut).info.check ?? null, null, 'a confirmed doubt is dropped')
const badForm = { ...form, map: 'https://evil.example/maps', open: '17:00', close: '09:00', people: [{ ...form.people[0], name: '', phones: '12', email: 'x' }, form.people[1]] }
eq([...branchProblems(badForm, p.info, false)], ['map', 'hours', 'name0', 'phones0', 'email0'], 'form problems')
const fresh = { ...toBranchForm(null), code: 'فرع  أسيوط' }
eq([[...branchProblems(fresh, p.info, true)], [...branchProblems({ ...fresh, code: ' ' }, p.info, true)], [...branchProblems({ ...fresh, code: 'فرع الجديدة' }, p.info, true)]], [['twin'], ['code'], []], 'new branch names')
eq(fromBranchForm({ ...fresh, code: 'فرع الجديدة' }, null).info.code, 'الجديدة', 'the word "branch" is not part of the name')
const put = putRecord(p, saved)
eq([put.info.map((b) => b.code), put.staff['AS-Kharga BR'] === p.staff['AS-Kharga BR'], put.staff['AS-Asyut DC'].length], [p.info.map((b) => b.code), true, 1], 'an edit keeps the order and the other branches')
eq(openIssues(p.issues, put.info, put.staff).filter((i) => i.branch === 'AS-Asyut DC').map((i) => i.code), [], 'fixed notes disappear')
const dropped = dropRecord(p, 'AS-Asyut DC')
eq([dropped.info.length, 'AS-Asyut DC' in dropped.staff], [3, false], 'delete')

eq(parseBranchSheet([['Name', 'Phone'], ['a', 'b']]).ok, false, 'an unrelated sheet is refused')

eq([SHIPPED_BRANCHES.length, SHIPPED_BRANCHES.filter((b) => !isNamed(b.code))], [75, []], 'every shipped branch has an Arabic name')
eq(/01\d{9}|@jt/.test(JSON.stringify(SHIPPED_BRANCHES)), false, 'no staff contacts in the shipped copy')

const best = (q: string) => clearWinner(searchBranches(SHIPPED_BRANCHES, q))?.code ?? null
for (const [q, want] of [
  ['اسوان', 'AS-Aswan DC'], ['فرع المعادى', 'CA-AL Maadi BR'], ['maadi', 'CA-AL Maadi BR'], ['mansora', 'MA-Mansoura DC'], ['سوهااج', 'AS-Sohag DC'],
  ['شرم الشيخ', 'IS-El Tor BR'], ['دكرنس', 'MA-Minet elnasr BR'], ['اكتوبر', 'GI-October BR'], ['lkw,vi', 'MA-Mansoura DC'],
  ['حدائق', null], ['القاهرة', null], ['kafr', null], ['', null],
] as const) eq(best(q), want, `search "${q}"`)

// Areas sheet: a small made-up version of it
const AREA_HEAD = ['Province', 'City', 'District/County', 'Branch Name', 'Parent-station', 'Second segment code']
const areaSheet = parseAreaSheet([
  AREA_HEAD,
  ['دمياط', 'فارسكور', 'الروضة', 'MA-Damietta BR', 'M AG', 'X01'],
  ['دمياط', 'فارسكور', 'الروضة', 'MA-Damietta BR', 'M AG', 'X01'],
  ['دمياط', 'فارسكور', 'عزبة الكاشف', 'MA-Damietta BR', 'M AG', 'X01'],
  ['الشرقية', 'فاقوس', 'الروضه', 'SH-Fakous BR', 'M AG', 'X02'],
  ['الشرقية', 'الزقازيق', 'بنايوس', 'SH-Hay El Zohor BR', 'M AG', 'X03'],
  ['الشرقية', 'الزقازيق', '', 'SH-Hay El Zohor BR', 'M AG', 'X03'],
  ['الإسكندرية', 'المنتزه', 'سيدي بشر قبلي', 'AL-Siouf BR', 'M AG', 'X04'],
  ['الإسكندرية', 'المنتزه', 'سيدى بشر قبلى', 'AL-Mandara BR', 'M AG', 'X04'],
  ['الإسكندرية', 'المنتزه', '', 'AL-ABIS DC', 'M AG', 'X05'],
  ['القاهرة', 'البساتين', 'فايدة كامل', 'CA-elbasateen DC', 'C AG', 'X06'],
  ['القاهرة', 'القاهرة', '', 'CA-Badr BR', 'C AG', 'X07'],
  ['القاهرة', 'noname', '', 'GI-Project BR', 'C AG', 'X08'],
  ['القاهرة', 'بدر', 'الحي الأول', '', 'C AG', 'X09'],
], SHIPPED_BRANCHES)
if (!areaSheet.ok) throw new Error('areas not parsed')
const issuesOf = (c: string) => areaSheet.issues.filter((i) => i.code === c).map((i) => i.branches.join('+') || i.text)
eq(areaSheet.count, 10, 'area lines kept')
eq(['two-branches', 'unknown-branch', 'shared-code', 'internal', 'duplicate', 'incomplete'].map(issuesOf), [['AL-Siouf BR+AL-Mandara BR'], ['CA-elbasateen DC'], ['AL-Siouf BR+AL-Mandara BR'], ['GI-Project BR'], ['MA-Damietta BR'], ['14: الحي الأول، بدر، القاهرة']], 'area notes')
eq([issuesOf('no-areas').includes('SH-Zagazig DC'), issuesOf('no-areas').includes('HUB')], [true, false], 'branches without areas; units are not branches')
eq([parseAreaSheet([HEAD], []).ok, parseBranchSheet([AREA_HEAD]).ok], [false, false], 'the two sheets are not mistaken for each other')
const linked = linkAreas(SHIPPED_BRANCHES, areaSheet.groups)
eq([linked.groups.filter((g) => g.branch === 'AL-ABIS BR').length, linked.info.length - SHIPPED_BRANCHES.length], [1, 1], 'DC and BR are one branch; an unknown branch gets an entry')
const findPlaces = createPlaceIndex(linked.groups)
const serving = (g: string) => new Set(linked.groups.filter((x) => x.governorate === g).map((x) => x.branch))
const ask = (q: string, picked: string | null = null) => {
  const a = answer(linked.info, findPlaces, q, picked, serving)
  return a.kind === 'branch' ? a.branch.code : a.kind === 'governorate' ? a.name : a.kind === 'choice' ? [a.guess, a.places.map((h) => h.group.branch).sort()] : a.kind
}
for (const [q, want] of [
  ['الروضه', [false, ['MA-Damietta BR', 'SH-Fakous BR']]],
  ['الروضة فارسكور', 'MA-Damietta BR'],
  ['الكاشف', 'MA-Damietta BR'],
  ['الزقازيق', 'SH-Hay El Zohor BR'],
  ['طناش', 'GI-Tanash BR'],
  ['سيدي بشر قبلى', [false, ['AL-Mandara BR', 'AL-Siouf BR']]],
  ['بنايوص', [true, ['SH-Hay El Zohor BR']]],
  ['محافظة الشرقية', 'الشرقية'],
  ['القاهرة', 'القاهرة'],
  ['محافظة دمياط', 'MA-Damietta BR'],
  ['فايده كامل', 'CA-elbasateen DC'],
  ['ظظظظظ', 'none'],
  ['', 'empty'],
] as const) eq(ask(q), want, `ask "${q}"`)
eq([ask('سيدي بشر قبلي', 'AL-Siouf BR'), ask('', 'AS-Aswan DC')], ['AL-Siouf BR', 'AS-Aswan DC'], 'a picked branch settles it')
for (const [aspect, room] of [[1, 6.5], [0.75, 9]]) {
  const world = buildWorld(linked.groups, aspect, room, 3)
  const dots = world.provinces.flatMap((p) => p.clusters.flatMap((c) => c.dots))
  const apart = world.provinces.every((a, i) => world.provinces.every((b, j) => i === j || Math.hypot(a.x - b.x, a.y - b.y) > a.r + b.r))
  eq([dots.length, apart], [areaSheet.count, true], `every line is one dot and governorates don't overlap (${aspect})`)
}

console.log(`${count - failed}/${count} passed`)
process.exit(failed ? 1 : 0)
