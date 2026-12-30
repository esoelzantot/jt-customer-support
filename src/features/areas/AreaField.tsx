import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import clsx from 'clsx'
import { arabicName } from '../branches/names.ts'
import type { AreaGroup } from '../branches/types.ts'
import { bounds, buildWorld, type Cluster, type Dot, type World } from './layout.ts'

export type Focus = {
  governorate: string | null
  /** The responsible branch: its dots turn red. */
  branch: string | null
  /** The searched areas; area null = the whole city. */
  places: { group: AreaGroup; area: string | null }[]
}

type Props = {
  groups: AreaGroup[]
  focus: Focus
  /** A city pointed at in the list beside the field. */
  city: AreaGroup | null
  onGovernorate: (name: string) => void
  onBranch: (code: string, governorate: string) => void
  onArea: (group: AreaGroup, area: string | null) => void
  onClear: () => void
}

const INK = [23, 18, 15]
const RED = [236, 28, 42]
const FULL = 2 * Math.PI
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const labelStyle = 'absolute start-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[0.8rem] font-bold transition-[opacity,background-color,color] duration-300 lg:text-sm'

type Label = { id: string; text: string; x: number; y: number; onClick: () => void }

/**
 * Every area in the country as a dot: gathered by branch, branches gathered by governorate.
 * One fixed picture and a camera. The names on it are real buttons; the sentence beside it does the same job by typing.
 */
export function AreaField({ groups, focus, city, onGovernorate, onBranch, onArea, onClear }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const labelEls = useRef(new Map<string, HTMLElement>())
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [pointed, setPointed] = useState<{ province: string; cluster: Cluster; dot: Dot | null } | null>(null)

  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setSize({ width: e.contentRect.width, height: e.contentRect.height }))
    watch.observe(box.current!)
    return () => watch.disconnect()
  }, [])
  const small = size.width < 600
  // Rounded, so that a scrollbar doesn't rearrange the country.
  const aspect = size.height ? Math.round((size.width / size.height) * 4) / 4 || 0.25 : 0
  const world = useMemo<World | null>(() => (aspect ? buildWorld(groups, aspect, small ? 9 : 6.5, small ? 4.5 : 3) : null), [groups, aspect, small])

  const scene = useMemo(() => {
    if (!world) return null
    const clusters = world.provinces.flatMap((p) => p.clusters)
    const lit = new Set<Dot>()
    const home = new Set<Cluster>()
    for (const { group, area } of focus.places)
      for (const c of clusters)
        if (c.branch === group.branch && c.governorate === group.governorate)
          for (const d of c.dots) if (d.group === group && (area === null || d.area === area)) {
            lit.add(d)
            home.add(c)
          }
    const own = focus.branch ? clusters.filter((c) => c.branch === focus.branch) : []
    const main = own.find((c) => home.has(c)) ?? own.find((c) => c.governorate === focus.governorate) ?? [...own].sort((a, b) => b.dots.length - a.dots.length)[0]
    const province = world.provinces.find((p) => p.name === focus.governorate)
    const shown = main ? [main] : province && !home.size ? [province] : home.size ? [...home] : null
    const view = shown ? bounds(shown) : { x: 0, y: 0, width: world.width, height: world.height }
    return { clusters, lit, home, own: new Set(own), main, province: main ? undefined : province, view, idle: !shown }
  }, [world, focus])

  const labels = useMemo<Label[]>(() => {
    if (!world || !scene) return []
    if (scene.main) return []
    if (scene.province && !scene.home.size) return scene.province.clusters.map((c) => ({ id: c.id, text: arabicName(c.branch), x: c.x, y: c.y + c.r, onClick: () => onBranch(c.branch, c.governorate) }))
    if (scene.home.size) return [...scene.home].slice(0, 12).map((c) => ({ id: c.id, text: arabicName(c.branch), x: c.x, y: c.y + c.r, onClick: () => onBranch(c.branch, c.governorate) }))
    return world.provinces.map((p) => ({ id: p.name, text: p.name, x: p.x, y: p.bottom, onClick: () => onGovernorate(p.name) }))
  }, [world, scene, onBranch, onGovernorate])

  const camera = useRef<{ x: number; y: number; scale: number } | null>(null)
  /** Eased per cluster: how visible, how red. */
  const looks = useRef(new Map<string, { alpha: number; red: number }>())
  const born = useRef(0)

  const target = useMemo(() => {
    if (!scene || !size.width) return null
    const margin = scene.idle ? (small ? 12 : 20) : small ? 36 : 64
    const fit = Math.min((size.width - margin * 2) / scene.view.width, (size.height - margin * 2 - 24) / scene.view.height)
    // A branch with three areas shouldn't become three footballs.
    return { x: scene.view.x, y: scene.view.y, scale: Math.min(fit, small ? 26 : 38) }
  }, [scene, size, small])

  useEffect(() => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx || !scene || !target || !world) return
    const ratio = Math.min(window.devicePixelRatio || 1, 2)
    el.width = size.width * ratio
    el.height = size.height * ratio
    const jump = still()
    if (!camera.current) camera.current = { ...target }
    born.current ||= performance.now()
    let frame = 0
    let last = performance.now()

    const draw = (now: number) => {
      const step = jump ? 1 : 1 - Math.exp(-(now - last) / 170)
      last = now
      const cam = camera.current!
      let moving = false
      const ease = (from: number, to: number, close: number) => {
        if (Math.abs(to - from) < close) return to
        moving = true
        return from + (to - from) * step
      }
      cam.scale = ease(cam.scale, target.scale, 0.005)
      cam.x = ease(cam.x, target.x, 0.005)
      cam.y = ease(cam.y, target.y, 0.005)
      const sx = (x: number) => size.width / 2 + (x - cam.x) * cam.scale
      const sy = (y: number) => size.height / 2 - 8 + (y - cam.y) * cam.scale

      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      ctx.clearRect(0, 0, size.width, size.height)
      const age = jump ? Infinity : now - born.current
      if (age < 1700) moving = true

      for (const c of scene.clusters) {
        const isPointed = pointed && (scene.idle ? pointed.province === c.governorate : pointed.cluster === c)
        const inView = scene.main ? scene.own.has(c) : scene.province ? c.governorate === scene.province.name : scene.home.size ? scene.home.has(c) : true
        const red = scene.own.has(c) || (isPointed && inView && !scene.home.size) ? 1 : 0
        const alpha = !inView ? 0.09 : (scene.home.size && !scene.main) || (scene.main && scene.lit.size) || (scene.main && city) ? 0.3 : 1
        const look = looks.current.get(c.id) ?? { alpha, red }
        look.alpha = ease(look.alpha, alpha, 0.01)
        look.red = ease(look.red, red, 0.01)
        looks.current.set(c.id, look)

        if (sx(c.x + c.r) < 0 || sx(c.x - c.r) > size.width || sy(c.y + c.r) < 0 || sy(c.y - c.r) > size.height) continue
        // Once, on arrival: each branch opens from its middle.
        const wait = (Math.hypot(c.x, c.y) / Math.max(world.width, world.height)) * 1200
        const open = 1 - (1 - Math.min(1, Math.max(0, (age - wait) / 900))) ** 4
        ctx.fillStyle = `rgba(${INK.map((v, i) => Math.round(v + (RED[i] - v) * look.red)).join()}, ${look.alpha * Math.min(1, open * 2)})`
        ctx.beginPath()
        for (const d of c.dots) {
          const [x, y, r] = [sx(c.x + (d.x - c.x) * open), sy(c.y + (d.y - c.y) * open), Math.max(0.7, d.r * cam.scale * open)]
          ctx.moveTo(x + r, y)
          ctx.arc(x, y, r, 0, FULL)
        }
        ctx.fill()
      }

      const strong = scene.main && city ? scene.main.dots.filter((d) => d.group === city) : [...scene.lit]
      ctx.fillStyle = `rgb(${RED.join()})`
      ctx.beginPath()
      for (const d of strong) {
        const r = Math.max(scene.main ? 0 : 3.5, d.r * cam.scale)
        ctx.moveTo(sx(d.x) + r, sy(d.y))
        ctx.arc(sx(d.x), sy(d.y), r, 0, FULL)
      }
      ctx.fill()
      const one = pointed?.dot && !scene.idle ? pointed.dot : scene.main && scene.lit.size === 1 ? [...scene.lit][0] : null
      if (one) {
        ctx.strokeStyle = `rgb(${INK.join()})`
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.arc(sx(one.x), sy(one.y), one.r * cam.scale + 6, 0, FULL)
        ctx.stroke()
      }

      const place = (id: string, x: number, y: number, gap: number) => {
        const label = labelEls.current.get(id)
        if (!label) return
        const half = label.offsetWidth / 2
        // Names stay on the picture even when their circle touches its edge.
        const left = Math.min(size.width - half, Math.max(half, sx(x))) - half
        label.style.transform = `translate(${document.documentElement.dir === 'rtl' ? left + half * 2 - size.width : left}px, ${Math.min(size.height - 28, sy(y) + gap)}px)`
      }
      for (const l of labels) place(l.id, l.x, l.y, 2)
      if (one) place('dot', one.x, one.y + one.r, 14)
      if (moving) frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [scene, target, size, world, labels, pointed, city])

  /** What is under the pointer: the dot first, else the circle around it. */
  const under = (e: MouseEvent) => {
    const cam = camera.current
    if (!cam || !world || !scene) return null
    const at = canvas.current!.getBoundingClientRect()
    const x = (e.clientX - at.left - size.width / 2) / cam.scale + cam.x
    const y = (e.clientY - at.top - size.height / 2 + 8) / cam.scale + cam.y
    for (const p of world.provinces) {
      if (Math.hypot(p.x - x, p.y - y) > p.r + 1) continue
      const near = (c: Cluster) => Math.hypot(c.x - x, c.y - y) - c.r
      const cluster = [...p.clusters].sort((a, b) => near(a) - near(b))[0]
      if (!scene.idle && near(cluster) > 0.6) return null
      const dot = cluster.dots.find((d) => Math.hypot(d.x - x, d.y - y) < 0.5) ?? null
      return { province: p.name, cluster, dot: cam.scale > 9 ? dot : null }
    }
    return null
  }
  const click = (e: MouseEvent) => {
    const hit = under(e)
    if (!hit) return scene?.idle ? undefined : onClear()
    if (scene?.idle) onGovernorate(hit.province)
    else if (scene?.main && scene.own.has(hit.cluster) && hit.dot) onArea(hit.dot.group, hit.dot.area)
    else if (scene?.main !== hit.cluster) onBranch(hit.cluster.branch, hit.cluster.governorate)
  }

  const only = scene?.main && scene.lit.size === 1 ? [...scene.lit][0] : null
  const named = (pointed?.dot && !scene?.idle ? pointed.dot : null) ?? only
  const remember = (id: string) => (el: HTMLElement | null) => {
    if (el) labelEls.current.set(id, el)
    else labelEls.current.delete(id)
  }

  return (
    <div ref={box} className="absolute inset-0 overflow-hidden">
      <canvas
        ref={canvas}
        aria-hidden
        className={clsx('absolute inset-0 size-full', !scene?.idle && '[mask-image:linear-gradient(to_right,transparent,black_12%,black_88%,transparent)]', pointed && 'cursor-pointer')}
        onMouseMove={(e) => {
          const hit = under(e)
          if (hit?.cluster !== pointed?.cluster || hit?.dot !== pointed?.dot) setPointed(hit)
        }}
        onMouseLeave={() => setPointed(null)}
        onClick={click}
      />
      {labels.map((l) => (
        <button key={l.id} ref={remember(l.id)} type="button" onClick={l.onClick} className={clsx(labelStyle, 'text-ink-700 [text-shadow:0_0_3px_var(--color-cream),0_0_3px_var(--color-cream),0_0_6px_var(--color-cream)] hover:bg-brand-600 hover:[text-shadow:none] hover:text-white', scene?.idle && pointed?.province === l.id && 'bg-brand-600 text-white [text-shadow:none]')}>
          {l.text}
        </button>
      ))}
      {named && (
        <span ref={remember('dot')} aria-hidden className={clsx(labelStyle, 'pointer-events-none z-10 bg-ink px-4 py-1.5 text-white')}>
          {named.area ?? named.group.city}
        </span>
      )}
    </div>
  )
}
