/** Town-level positions [latitude, longitude], only for placing dots on the drawn map. The exact spot is the branch's map link. */
const PLACES: Record<string, [number, number]> = {
  'AS-Kom ombo BR': [24.47, 32.95], 'AS-Aswan DC': [24.09, 32.9], 'AS-Luxor BR': [25.69, 32.64], 'AS-Qena DC': [26.16, 32.72],
  'AS-Red Sea BR': [27.25, 33.81], 'AS-Kharga BR': [25.44, 30.55], 'AS-Sohag DC': [26.56, 31.7], 'AS-Asyut DC': [27.19, 31.18],
  'BS-Beni Suef DC': [29.07, 31.1], 'BS-Minya DC': [28.09, 30.75], 'BS-Faiyum DC': [29.31, 30.84],
  'AL-ABIS BR': [31.18, 29.98], 'AL-Agamy BR': [31.08, 29.74], 'AL-Mandara BR': [31.28, 30.02], 'AL-Siouf BR': [31.24, 30.0], 'AL-NEW MATROUH BR': [31.34, 27.25],
  'BE-Abu Elmatamier BR': [30.91, 30.17], 'BE-Damanhur DC': [31.04, 30.47], 'BE-Desouk BR': [31.13, 30.65], 'BE-Etay Elbaroud BR': [30.89, 30.66],
  'BE-Kafr Al-Sheikh DC': [31.11, 30.94], 'BE-Kafr Eldwar BR': [31.13, 30.13],
  'IS-El Tor BR': [27.9, 34.3], 'IS-Ismailia DC': [30.6, 32.27], 'IS-Port Said BR': [31.25, 32.29], 'IS-Suez DC': [29.97, 32.53],
  'SH-10th ofRamadan BR': [30.3, 31.75], 'SH-Fakous BR': [30.73, 31.8], 'SH-Hay El Zohor BR': [30.6, 31.52], 'SH-Menya EL Qamh BR': [30.52, 31.35], 'SH-Zagazig DC': [30.58, 31.5],
  'MA-Mansoura DC': [31.02, 31.39], 'MA-Saad zaghloul BR': [31.045, 31.375], 'MA-Minet elnasr BR': [31.09, 31.6], 'MA-Talkha BR': [31.06, 31.37],
  'MA-Mit ghamr BR': [30.72, 31.26], 'MA-Senbellawein BR': [30.93, 31.43], 'MA-Damietta BR': [31.42, 31.81],
  'TA-Quweisna BR': [30.56, 31.15], 'TA-Shebeen El-Kom DC': [30.56, 31.01], 'TA-Tanta DC': [30.79, 31.0], 'TA-Sadate BR': [30.37, 30.52], 'TA-Mahallah BR': [30.97, 31.17],
  'CA-Heliopolis BR': [30.091, 31.324], 'CA-New Cairo BR': [30.055, 31.43], 'CA-Tagamoa BR': [29.99, 31.39], 'CA-Nasr city BR': [30.045, 31.37], 'CA- Zakr BR': [30.06, 31.34],
  'CA-AL Maadi BR': [29.975, 31.28], 'CA-elbasateen DC': [29.99, 31.29], 'CA-Old cairo BR': [30.01, 31.305], 'CA-Shorouk BR': [30.12, 31.61], 'CA-Badr BR': [30.14, 31.74], 'CA-Salam BR': [30.17, 31.42],
  'GI-Qalyup BR': [30.18, 31.205], 'GI-Tokh BR': [30.354, 31.2], 'GI-Obour BR': [30.228, 31.47], 'GI-Shubra Khaymah BR': [30.155, 31.32], 'GI-Benha BR': [30.46, 31.185],
  'CA-Moassa BR': [30.115, 31.25], 'CA-Abaasia BR': [30.065, 31.275], 'CA-Helwan BR': [29.85, 31.335], 'CA-Maasra BR': [29.905, 31.3], 'GI-Mohandessen BR': [30.055, 31.2],
  'CA-Al Zaytoun BR': [30.108, 31.3], 'GI-Imbaba BR': [30.085, 31.21], 'GI-Tanash BR': [30.132, 31.174], 'GI-EL Ayat BR': [29.77, 31.25], 'GI-Haram BR': [29.995, 31.175],
  'GI-NEW FAISAL BR': [30.015, 31.15], 'GI-El-sheikh Zaid BR': [30.04, 30.98], 'GI-October BR': [29.97, 30.94], 'GI-OctoberGardens BR': [29.92, 31.02], 'GI-Pyramids Gardens': [29.983, 31.1],
  'Drop points': [30.145, 31.29], HUB: [30.27, 31.7],
}

export type Point = { x: number; y: number }
const UNIT = 60
const WEST = 24.5
const NORTH = 31.9
const project = (lat: number, lon: number): Point => ({ x: (lon - WEST) * Math.cos((27 * Math.PI) / 180) * UNIT, y: (NORTH - lat) * UNIT })
const far = project(21.8, 37.1)
export const MAP = { width: far.x, height: far.y }

export const placeOf = (code: string): Point | null => (PLACES[code] ? project(...PLACES[code]) : null)

/** Egypt's outline, [longitude, latitude], simplified. */
const OUTLINE = [
  [25.15, 31.6], [25.9, 31.62], [27.2, 31.4], [28, 31.1], [29, 30.85], [29.6, 31], [30, 31.3], [30.4, 31.5], [31, 31.62], [31.9, 31.55], [32.3, 31.3], [33, 31.12], [33.8, 31.17], [34.22, 31.33],
  [34.9, 29.5], [34.65, 28.7], [34.45, 28.2], [34.28, 27.72], [33.8, 28.05], [33.2, 28.6], [32.85, 29.2], [32.6, 29.95], [32.4, 29.6], [32.65, 28.95], [33, 28.35], [33.55, 27.85], [33.87, 27.2],
  [34.3, 26.1], [34.9, 25.05], [35.5, 24], [35.6, 23.5], [35.8, 22.9], [36.9, 22], [25, 22], [25, 29.2], [24.7, 30.1], [25, 30.8],
].map(([lon, lat]) => project(lat, lon))

const inside = ({ x, y }: Point) => {
  let hit = false
  for (let i = 0, j = OUTLINE.length - 1; i < OUTLINE.length; j = i++) {
    const [a, b] = [OUTLINE[i], OUTLINE[j]]
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) hit = !hit
  }
  return hit
}

/** The country as a grid of dots: one path of zero-length strokes. */
export const LAND = (() => {
  const step = 10
  let d = ''
  for (let row = 0; row * step < MAP.height; row++)
    for (let x = row % 2 ? step / 2 : 0; x < MAP.width; x += step) if (inside({ x, y: row * step })) d += `M${x.toFixed(1)} ${row * step}h0`
  return d
})()

/** A smooth curve through the points (Catmull-Rom as Béziers). */
const curve = (points: number[][]) => {
  const p = points.map(([lon, lat]) => project(lat, lon))
  const n = (v: number) => v.toFixed(1)
  return p.slice(1).reduce((d, to, i) => {
    const from = p[i]
    const [before, after] = [p[i - 1] ?? from, p[i + 2] ?? to]
    return `${d}C${n(from.x + (to.x - before.x) / 6)} ${n(from.y + (to.y - before.y) / 6)} ${n(to.x - (after.x - from.x) / 6)} ${n(to.y - (after.y - from.y) / 6)} ${n(to.x)} ${n(to.y)}`
  }, `M${n(p[0].x)} ${n(p[0].y)}`)
}
export const NILE =
  curve([[31.3, 22], [31.6, 22.5], [32.3, 22.75], [32.9, 23.4], [32.9, 24.1], [32.93, 24.5], [32.85, 25], [32.55, 25.4], [32.7, 25.75], [32.75, 26.15], [32.25, 26.05], [31.7, 26.55], [31.2, 27.2], [30.85, 27.7], [30.75, 28.1], [30.85, 28.7], [31.15, 29.1], [31.27, 29.6], [31.23, 30.1], [30.85, 30.55], [30.75, 31], [30.4, 31.47]]) +
  curve([[31.23, 30.1], [31.2, 30.45], [31.25, 30.75], [31.4, 31.05], [31.84, 31.5]])

export type View = { x: number; y: number; scale: number }
export const WHOLE: View = { x: MAP.width / 2, y: MAP.height / 2, scale: 1 }

/** Close enough to tell this dot from its nearest neighbour. */
export function viewOf(p: Point, others: Point[]): View {
  const nearest = Math.min(...others.map((o) => Math.hypot(o.x - p.x, o.y - p.y)).filter((d) => d > 0.01), 20)
  return { ...p, scale: Math.min(16, Math.max(3, 60 / nearest)) }
}

export function viewAround(points: Point[]): View {
  if (!points.length) return WHOLE
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const fit = Math.min(MAP.width / (right - left + 1), MAP.height / (bottom - top + 1)) * 0.65
  return { x: (left + right) / 2, y: (top + bottom) / 2, scale: Math.min(9, Math.max(1, fit)) }
}
