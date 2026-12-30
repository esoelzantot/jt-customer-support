export type Box = { x: number; y: number; width: number; height: number }

/**
 * Fills a rectangle with one box per weight, heaviest first (squarified treemap), starting at the right.
 * Boxes come out a little wider than tall, because they hold names. Weights must be sorted, largest first.
 */
export function mosaic(weights: number[], width: number, height: number, gap: number): Box[] {
  const WIDE = 1.3
  const total = weights.reduce((a, b) => a + b, 0)
  if (!total || width <= 0 || height <= 0) return []
  // Worked out on a squeezed page, then stretched back.
  let free = { x: 0, y: 0, width: width / WIDE, height }
  const areas = weights.map((w) => (w / total) * free.width * free.height)
  const boxes: Box[] = []
  /** How far the worst box in a row is from a square. */
  const worst = (row: number[], side: number) => {
    const thick = row.reduce((a, b) => a + b, 0) / side
    return Math.max(...row.map((a) => Math.max(thick / (a / thick), a / thick / thick)))
  }
  for (let i = 0; i < areas.length; ) {
    const side = Math.min(free.width, free.height)
    let row = [areas[i]]
    while (i + row.length < areas.length && worst([...row, areas[i + row.length]], side) <= worst(row, side)) row = [...row, areas[i + row.length]]
    const thick = row.reduce((a, b) => a + b, 0) / side
    let at = 0
    for (const a of row) {
      const long = a / thick
      boxes.push(free.width >= free.height ? { x: free.x, y: free.y + at, width: thick, height: long } : { x: free.x + at, y: free.y, width: long, height: thick })
      at += long
    }
    free = free.width >= free.height ? { ...free, x: free.x + thick, width: free.width - thick } : { ...free, y: free.y + thick, height: free.height - thick }
    i += row.length
  }
  return boxes.map((b) => ({ x: width - (b.x + b.width) * WIDE + gap / 2, y: b.y + gap / 2, width: b.width * WIDE - gap, height: b.height - gap }))
}

/** Largest size at which a name fits, on one line or a word per line. */
export function fitName(name: string, width: number, height: number, max: number) {
  const words = name.split(' ')
  const LETTER = 0.56
  const oneLine = Math.min(width / (name.length * LETTER), height / 1.3)
  const stacked = Math.min(width / (Math.max(...words.map((w) => w.length)) * LETTER), height / (words.length * 1.3))
  return Math.max(12, Math.min(max, Math.max(oneLine, stacked)))
}
