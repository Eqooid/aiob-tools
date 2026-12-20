export type Documents = { original: string; modified: string }
export type Cell = { line: number; text: string; terminated: boolean }
export type Row = {
  original: Cell | null
  modified: Cell | null
  changed: boolean
}
export type DiffResult = {
  rows: Row[]
  summary: { changes: number; additions: number; deletions: number }
}
export type DiffWorkspace = Documents & { result?: DiffResult }
export type Request = Documents & { id: number }
export type Response = { id: number; result?: DiffResult }

export const empty: Documents = { original: '', modified: '' }
export const maxLines = 20_000
const maxBytes = 1024 * 1024

export function stats(text: string) {
  let lines = 0
  let characters = 0
  for (let i = 0; i < text.length; i++) {
    const code = text.codePointAt(i)!
    if (code === 10 || (code === 13 && text.charCodeAt(i + 1) !== 10)) lines++
    if (code > 0xffff) i++
    characters++
  }
  if (text && !text.endsWith('\n') && !text.endsWith('\r')) lines++
  return { lines, characters }
}

export function inputError({ original, modified }: Documents) {
  for (const [label, text] of [['Original', original], ['Modified', modified]] as const) {
    // UTF-8 always uses at least one byte per UTF-16 unit. Bound the encoder allocation.
    if (text.length > maxBytes || new TextEncoder().encode(text).length > maxBytes) {
      return label + ' text exceeds the 1 MiB limit.'
    }
    if (stats(text).lines > maxLines) return label + ' text exceeds the 20,000-line limit.'
  }
}

export function swap({ original, modified }: Documents): Documents {
  return { original: modified, modified: original }
}

export function quantity(n: number, unit: string) {
  return n.toLocaleString('en-US') + ' ' + unit + (n === 1 ? '' : 's')
}

export function summaryText({ changes, additions, deletions }: DiffResult['summary']) {
  if (!changes) return 'No differences found.'
  return quantity(changes, 'change') + ' · +' + quantity(additions, 'addition') + ' · −' + quantity(deletions, 'deletion')
}

export const pageSize = 250
export function pageRange(total: number, page: number) {
  const last = Math.max(0, Math.ceil(total / pageSize) - 1)
  const start = Math.max(0, Math.min(page, last)) * pageSize
  return { start, end: Math.min(start + pageSize, total), last }
}
