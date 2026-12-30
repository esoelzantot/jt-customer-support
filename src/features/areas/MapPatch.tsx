import { LAND, MAP, NILE, placeOf } from '../branches/geo.ts'

const ZOOM = 1.25
const [WIDTH, HEIGHT] = [MAP.width * ZOOM, MAP.height * ZOOM]
/** The dotted map of the branches page as one image, so dozens of cards share a single drawing. Colours: ink-300. */
const DRAWING = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${MAP.width} ${MAP.height}" fill="none" stroke="#bdb5b2" stroke-linecap="round" stroke-linejoin="round"><path d="${LAND}" stroke-width="2"/><path d="${NILE}" stroke-width="2.4"/></svg>`,
)}")`

/** The branch's own corner of Egypt, behind its card: the branch is always at the same spot and the map moves under it. Needs a `group relative overflow-hidden` parent. */
export function MapPatch({ code }: { code: string }) {
  const p = placeOf(code)
  if (!p) return null
  const [x, y] = [p.x * ZOOM, p.y * ZOOM]
  return (
    <span aria-hidden className="pointer-events-none absolute inset-y-0 end-0 w-3/5 overflow-hidden [mask-image:linear-gradient(to_right,black_25%,transparent_92%)]">
      <span className="absolute top-[62%] left-10 sm:left-14">
        <span
          className="absolute transition-transform duration-700 ease-out-expo group-hover:scale-150 group-focus-visible:scale-150 motion-reduce:transition-none"
          style={{ width: WIDTH, height: HEIGHT, left: -x, top: -y, transformOrigin: `${x}px ${y}px`, backgroundImage: DRAWING }}
        />
        <span className="absolute -top-4 -left-4 size-8 scale-50 rounded-full bg-brand-600/15 transition-transform duration-700 ease-out-expo group-hover:scale-125 group-focus-visible:scale-125 motion-reduce:transition-none" />
        <span className="absolute -top-1.5 -left-1.5 size-3 rounded-full border-2 border-white bg-brand-600" />
      </span>
    </span>
  )
}
