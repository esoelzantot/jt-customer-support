import { strFromU8, unzipSync } from 'fflate'
import type { Grid } from './sheetParser.ts'

export type WorkbookSheet = { name: string; hidden: boolean; grid: Grid }

const MAX_FILE = 10 * 1024 * 1024
const MAX_UNZIPPED = 80 * 1024 * 1024
const MAX_ROWS = 50_000
const MAX_COLS = 200

export type ReadErrorCode = 'too-big' | 'old-format' | 'not-xlsx' | 'broken'
export class WorkbookError extends Error {
  code: ReadErrorCode
  constructor(code: ReadErrorCode) {
    super(code)
    this.code = code
  }
}

const all = (node: Document | Element, tag: string) => [...node.getElementsByTagNameNS('*', tag)]
const attr = (el: Element, name: string) => el.getAttribute(name) ?? ''
/** Text of a cell/shared string, without the phonetic hints Excel may store next to it. */
const textOf = (el: Element) => all(el, 't').filter((t) => (t.parentNode as Element).localName !== 'rPh').map((t) => t.textContent ?? '').join('')

function cellRef(ref: string) {
  const m = ref.match(/^([A-Z]+)(\d+)$/)
  if (!m) return null
  return { c: [...m[1]].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1, r: Number(m[2]) - 1 }
}

/** Reads every sheet of an .xlsx as plain text cells, with merged ranges filled in. Runs in the browser; nothing is uploaded. */
export async function readWorkbook(file: File): Promise<WorkbookSheet[]> {
  if (file.size > MAX_FILE) throw new WorkbookError('too-big')
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new WorkbookError('old-format')
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new WorkbookError('not-xlsx')

  let files: Record<string, Uint8Array>
  let total = 0
  try {
    files = unzipSync(bytes, {
      filter: (f) => {
        if (!/^xl\/(workbook\.xml|sharedStrings\.xml|_rels\/workbook\.xml\.rels|worksheets\/[^/]+\.xml)$/i.test(f.name)) return false
        total += f.originalSize
        if (total > MAX_UNZIPPED) throw new WorkbookError('too-big')
        return true
      },
    })
  } catch (e) {
    throw e instanceof WorkbookError ? e : new WorkbookError('broken')
  }

  const xml = (path: string) => {
    const data = files[path] ?? files[Object.keys(files).find((k) => k.toLowerCase() === path.toLowerCase()) ?? '']
    if (!data) return null
    const doc = new DOMParser().parseFromString(strFromU8(data), 'application/xml')
    if (all(doc, 'parsererror').length) throw new WorkbookError('broken')
    return doc
  }

  const book = xml('xl/workbook.xml')
  const rels = xml('xl/_rels/workbook.xml.rels')
  if (!book || !rels) throw new WorkbookError('not-xlsx')
  const target = new Map(all(rels, 'Relationship').map((r) => [attr(r, 'Id'), attr(r, 'Target')]))
  const strings = xml('xl/sharedStrings.xml')
  const shared = strings ? all(strings, 'si').map(textOf) : []

  return all(book, 'sheet').flatMap((s) => {
    const id = [...s.attributes].find((a) => a.localName === 'id')?.value ?? ''
    const path = (target.get(id) ?? '').replace(/^\//, '')
    const doc = path ? xml(path.startsWith('xl/') ? path : `xl/${path}`) : null
    if (!doc) return []

    const grid: Grid = []
    for (const cell of all(doc, 'c')) {
      const at = cellRef(attr(cell, 'r'))
      if (!at || at.r >= MAX_ROWS || at.c >= MAX_COLS) continue
      const type = attr(cell, 't')
      const v = all(cell, 'v')[0]?.textContent ?? ''
      const value = type === 's' ? (shared[Number(v)] ?? '') : type === 'inlineStr' ? textOf(cell) : type === 'e' ? '' : v
      if (value === '') continue
      while (grid.length <= at.r) grid.push([])
      grid[at.r][at.c] = value
    }
    for (const merge of all(doc, 'mergeCell')) {
      const [a, b] = attr(merge, 'ref').split(':').map(cellRef)
      if (!a || !b || a.r >= grid.length) continue
      const value = grid[a.r]?.[a.c]
      if (value === undefined) continue
      for (let r = a.r; r <= Math.min(b.r, grid.length - 1); r++) for (let c = a.c; c <= Math.min(b.c, MAX_COLS - 1); c++) grid[r][c] ??= value
    }
    // Rows are built cell by cell, so fill the holes.
    const filled = grid.map((line) => Array.from({ length: line.length }, (_, c) => line[c] ?? ''))
    return [{ name: attr(s, 'name'), hidden: attr(s, 'state') !== '' && attr(s, 'state') !== 'visible', grid: filled }]
  })
}
