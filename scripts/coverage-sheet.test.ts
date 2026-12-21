/** Sheet import, diff and dashboard form:  npm run test:sheet */
import { composePickup, toForm } from '../src/features/coverage/areaForm.ts'
import { interpret } from '../src/features/coverage/interpret.ts'
import { REMOTE_AREAS } from '../src/features/coverage/remoteAreas.ts'
import { diffRows, parseSheet, type Grid } from '../src/features/coverage/sheetParser.ts'

let failed = 0
let count = 0
const eq = (got: unknown, want: unknown, label: string) => {
  count++
  if (JSON.stringify(got) === JSON.stringify(want)) return
  failed++
  console.log(`FAIL ${label}\n   got  ${JSON.stringify(got)}\n   want ${JSON.stringify(want)}`)
}

const H1 = ['Agency', 'BR Name', 'Zone (Remote/ Dangerous)', "Nearest Pickup Point (If it's dangerous area)", ...Array(7).fill('Remote Area - Serving Days'), 'Notes']
const H2 = [...H1.slice(0, 4), 'Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', '']
const parse = (g: Grid) => {
  const p = parseSheet(g)
  if (!p.ok) throw new Error('not parsed: ' + p.missing)
  return p
}

const real = parse([H1, H2, ['Cairo RG', 'CA-Badr BR', ' العاصمه \n الاداريه', 'تخدم في الأيام المحددة فقط', '0', '1', '0', '1', '0', '1', '', '']])
eq(real.rows, [{ row: 3, agency: 'cairo', branch: 'CA-Badr BR', area: 'العاصمه الاداريه', pickup: 'تخدم في الأيام المحددة فقط', days: ['sun', 'tue', 'thu'] }], 'the real two-row header')

const moved = parse([['آخر تحديث'], [], ['اسم المنطقة', 'الفرع', 'نقطة الاستلام', 'الجمعة', 'الخميس', 'الأربعاء', 'الثلاثاء', 'الاثنين', 'الأحد', 'السبت'], ['سيوه', 'al-matrouh br', 'مطروح', '1', '', '', '', '', '', 'نعم']])
eq([moved.rows[0].branch, moved.rows[0].days, moved.rows[0].row], ['AL-Matrouh BR', ['sat', 'fri'], 4], 'Arabic headers, other order, title rows above')

const bad = parseSheet([['Name', 'Phone'], ['a', 'b']])
eq(!bad.ok && bad.missing.includes('area') && bad.found, ['Name', 'Phone', 'a', 'b'], 'an unrelated sheet is refused, and says what it saw')

const day0 = Array(7).fill('0')
const messy = parse([H2, ['East RG', 'IS Port Said BR', 'أ منطقة', 'نقطة', ...day0], ['East RG', 'IS-Port Said BR', 'أ منطقه', 'نقطة', ...day0], ['East RG', 'XX-New BR', 'ب منطقة', '', ...day0], ['East RG', 'XX-New BR', '', 'نقطة', ...day0], ['East RG', '', 'ج منطقة', 'نقطة', 'maybe', ...day0.slice(1)], []])
eq(messy.issues.map((i) => [i.code, i.row]), [['duplicate', 3], ['new-branch', 4], ['no-pickup', 4], ['no-area', 5], ['bad-day', 6], ['no-branch', 6]], 'issues')
eq(messy.rows.length, 3, 'duplicate and nameless lines are left out')

const r = (row: number, area: string, pickup: string, branch = 'AS-Qena DC') => ({ row, agency: 'asyut', branch, area, pickup, days: [] })
const d = diffRows([r(1, 'أ', 'x'), r(2, 'ب', 'x'), r(3, 'ج', 'x'), r(4, 'ج', 'y')], [r(1, 'ج', 'y'), r(2, 'أ', 'z'), r(3, 'د', 'x'), r(4, 'ج', 'x')])
eq([d.same, d.added.map((x) => x.area), d.removed.map((x) => x.area), d.changed.map((c) => [c.before.pickup, c.after.pickup])], [2, ['د'], ['ب'], [['x', 'z']]], 'diff ignores order and repeated names')
const unique = [...new Map(REMOTE_AREAS.map((x) => [JSON.stringify({ ...x, row: 0 }), x])).values()]
const again = diffRows(REMOTE_AREAS, unique)
eq([again.added.length, again.removed.length, again.changed.length], [0, 0, 0], 'dropping a duplicated line is not a change')

const meaning = (row: (typeof REMOTE_AREAS)[number]) => { const i = interpret(row); return [i.mode, i.everyNDays, i.timesPerWeek, i.days] }
const lossy = REMOTE_AREAS.filter((x) => JSON.stringify(meaning(x)) !== JSON.stringify(meaning({ ...x, pickup: composePickup(toForm(x)) })))
eq(lossy.map((x) => x.row), [], 'opening and saving any area in the form keeps its meaning')

console.log(`${count - failed}/${count} checks passed`)
process.exit(failed ? 1 : 0)
