import { branchKey } from '../branches/names.ts'
import type { AreaGroup } from '../branches/types.ts'

/** One area. A city the sheet lists without areas is one dot too (`area` null). */
export type Dot = { x: number; y: number; r: number; group: AreaGroup; area: string | null }
/** One branch's areas inside one governorate, arranged like the seeds of a sunflower. */
export type Cluster = { id: string; governorate: string; branch: string; x: number; y: number; r: number; dots: Dot[] }
export type Province = { name: string; x: number; y: number; r: number; /** Lowest edge, where the name goes. */ bottom: number; clusters: Cluster[] }
export type World = { provinces: Province[]; width: number; height: number }
type Circle = { x: number; y: number; r: number }

const GOLDEN = Math.PI * (3 - Math.sqrt(5))
/** Distance between neighbouring dots is about 1. */
const SPREAD = 0.56

/** Pulls circles together without letting them overlap. Same input, same picture. */
function pack<T extends Circle>(circles: T[], gap: number, aspect = 1): T[] {
  circles.sort((a, b) => b.r - a.r)
  circles.forEach((c, i) => {
    const d = Math.sqrt(i) * circles[0].r
    c.x = Math.cos(i * GOLDEN) * d * aspect
    c.y = Math.sin(i * GOLDEN) * d
  })
  const rounds = 400
  for (let n = 0; n < rounds; n++) {
    const pull = 0.03 * (1 - n / rounds)
    for (const c of circles) {
      c.x -= (c.x * pull) / aspect
      c.y -= c.y * pull * aspect
    }
    for (let pass = 0; pass < 3; pass++)
      for (let i = 0; i < circles.length; i++)
        for (let j = i + 1; j < circles.length; j++) {
          const [a, b] = [circles[i], circles[j]]
          const [dx, dy] = [b.x - a.x, b.y - a.y]
          const d = Math.hypot(dx, dy) || 0.01
          const push = a.r + b.r + gap - d
          if (push <= 0) continue
          const share = b.r / (a.r + b.r)
          a.x -= (dx / d) * push * share
          a.y -= (dy / d) * push * share
          b.x += (dx / d) * push * (1 - share)
          b.y += (dy / d) * push * (1 - share)
        }
  }
  return circles
}

function sunflower(groups: AreaGroup[]): Dot[] {
  const areas = groups.flatMap((group) => [...(group.unnamed || !group.areas.length ? [null] : []), ...group.areas].map((area) => ({ group, area })))
  const seeds = areas.map((_, i) => {
    const [angle, d] = [i * GOLDEN, SPREAD * Math.sqrt(i + (areas.length > 1 ? 0.5 : 0))]
    // Seeds shrink towards the rim, like a halftone.
    return { angle: angle % (2 * Math.PI), x: Math.cos(angle) * d, y: Math.sin(angle) * d, r: 0.4 - 0.16 * (i / areas.length) }
  })
  // Sorted by direction, each city gets a slice of its own.
  seeds.sort((a, b) => a.angle - b.angle)
  return areas.map((a, i) => ({ ...a, x: seeds[i].x, y: seeds[i].y, r: seeds[i].r }))
}

/** `aspect` = width / height of the space the whole picture should fill. `room` and `gap` keep circles far enough apart for their names. */
export function buildWorld(groups: AreaGroup[], aspect: number, room: number, gap: number): World {
  const by = new Map<string, Map<string, AreaGroup[]>>()
  for (const g of groups) {
    const branches = by.get(g.governorate) ?? new Map<string, AreaGroup[]>()
    branches.set(g.branch, [...(branches.get(g.branch) ?? []), g])
    by.set(g.governorate, branches)
  }
  const provinces = [...by].map(([name, branches]): Province => {
    const clusters = pack(
      [...branches].map(([branch, own]): Cluster => {
        const dots = sunflower(own)
        return { id: `${name}|${branchKey(branch)}`, governorate: name, branch, x: 0, y: 0, r: Math.max(2.1, SPREAD * Math.sqrt(dots.length) + 0.5), dots }
      }),
      1.8,
    )
    if (clusters.length === 1) clusters[0].x = clusters[0].y = 0
    const box = bounds(clusters)
    for (const c of clusters) {
      c.x -= box.x
      c.y -= box.y
    }
    return { name, x: 0, y: 0, r: Math.max(...clusters.map((c) => Math.hypot(c.x, c.y) + c.r)), bottom: 0, clusters }
  })
  const spots = pack(provinces.map((p) => ({ x: 0, y: 0, r: Math.max(p.r + 1, room), p })), gap, Math.sqrt(aspect))
  const box = bounds(spots)
  for (const s of spots) {
    s.p.x = s.x - box.x
    s.p.y = s.y - box.y
    s.p.bottom = s.p.y + Math.max(...s.p.clusters.map((c) => c.y + c.r))
    // From here on everything is in world coordinates.
    for (const c of s.p.clusters) {
      c.x += s.p.x
      c.y += s.p.y
      for (const d of c.dots) {
        d.x += c.x
        d.y += c.y
      }
    }
  }
  return { provinces, width: box.width, height: box.height }
}

export function bounds(circles: Circle[]) {
  const left = Math.min(...circles.map((c) => c.x - c.r))
  const right = Math.max(...circles.map((c) => c.x + c.r))
  const top = Math.min(...circles.map((c) => c.y - c.r))
  const bottom = Math.max(...circles.map((c) => c.y + c.r))
  return { x: (left + right) / 2, y: (top + bottom) / 2, width: right - left, height: bottom - top }
}
