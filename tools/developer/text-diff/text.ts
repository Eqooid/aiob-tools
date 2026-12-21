export type Documents = { original: string; modified: string }
export type Cell = { line: number; text: string; terminated: boolean }
export type Row = {
  original: Cell | null
  modified: Cell | null
  changed: boolean
}
export const labels = {
  ignoreCase: 'Ignore case',
  ignoreWhitespace: 'Ignore leading/trailing whitespace',
  ignoreEmptyLines: 'Ignore empty lines',
}
export type Options = Record<keyof typeof labels, boolean>
export const defaults: Options = { ignoreCase: false, ignoreWhitespace: false, ignoreEmptyLines: false }
export const optionKeys = Object.keys(labels) as (keyof Options)[]
export type View = 'side' | 'unified'
export type Group = { side: number; unified: number; removed: number; added: number }
export type Position = { page: number; active?: number }
export type DiffResult = {
  groups: Group[]
  unifiedLength: number
  rows: Row[]
  summary: { changes: number; additions: number; deletions: number }
}
export type Draft = Documents & { options?: Options; view?: View }
export type DiffWorkspace = Draft & { result?: DiffResult; position?: Position }
export type Request = Draft & { id: number }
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

export function summaryText({ changes, additions, deletions }: DiffResult['summary'], filtered = false) {
  if (!changes) return filtered ? 'No differences found with the current options.' : 'No differences found.'
  return quantity(changes, 'change') + ' · +' + quantity(additions, 'addition') + ' · −' + quantity(deletions, 'deletion')
}

export const pageSize = 250
export function pageRange(total: number, page: number) {
  const last = Math.max(0, Math.ceil(total / pageSize) - 1)
  const start = Math.max(0, Math.min(page, last)) * pageSize
  return { start, end: Math.min(start + pageSize, total), last }
}

export function draft(state: DiffWorkspace, documents: Documents, options = state.options): DiffWorkspace {
  return { original: documents.original, modified: documents.modified, options, view: state.view }
}

type Keys = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey' | 'isComposing' | 'repeat' | 'defaultPrevented'>

export function shortcut(event: Keys, comparing: boolean, blocked: boolean) {
  if (blocked || event.defaultPrevented || event.repeat || event.isComposing || event.shiftKey) return
  if (!comparing && event.key === 'Enter' && !event.altKey && event.ctrlKey !== event.metaKey) return 'compare'
  if (comparing && event.altKey && !event.ctrlKey && !event.metaKey) {
    if (event.key.toLowerCase() === 'j') return 1
    if (event.key.toLowerCase() === 'k') return -1
  }
}
