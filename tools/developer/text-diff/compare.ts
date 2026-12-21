import { diffArrays } from 'diff'
import { defaults, maxLines, type Cell, type DiffResult, type Draft, type Group, type Options, type Row } from './text'

export function normalize(text: string) {
  return text.replace(/\r\n?/g, '\n')
}

function tokenize(source: string, options: Options) {
  const cells: Cell[] = []
  const keys: string[] = []
  const lines = normalize(source).split('\n')
  const last = lines.length - 1
  for (let i = 0; i < lines.length; i++) {
    const text = lines[i]!
    if (i === last && !text) break
    if (options.ignoreEmptyLines && !text.trim()) continue
    const terminated = i < last
    cells.push({ line: i + 1, text, terminated })
    let key = options.ignoreWhitespace ? text.trim() : text
    if (options.ignoreCase) key = key.toLowerCase()
    // Blank-line filtering compares retained content independently of trailing separators.
    keys.push(terminated && !options.ignoreEmptyLines ? key + '\n' : key)
  }
  return { cells, keys }
}

export function compare({ original, modified, options = defaults }: Draft): DiffResult | undefined {
  const left = tokenize(original, options)
  const right = tokenize(modified, options)
  const parts = diffArrays(left.keys, right.keys, {
    maxEditLength: left.keys.length && right.keys.length ? 2000 : maxLines,
    timeout: 1000,
  })
  if (!parts) return undefined

  const rows: Row[] = []
  const groups: Group[] = []
  const summary = { changes: 0, additions: 0, deletions: 0 }
  let a = 0
  let b = 0
  let unifiedLength = 0
  let removed = 0
  let added = 0

  function flush() {
    if (!removed && !added) return
    groups.push({ side: rows.length, unified: unifiedLength, removed, added })
    summary.changes++
    summary.deletions += removed
    summary.additions += added
    unifiedLength += removed + added
    for (let i = 0; i < Math.max(removed, added); i++) {
      rows.push({
        changed: true,
        original: i < removed ? left.cells[a++]! : null,
        modified: i < added ? right.cells[b++]! : null,
      })
    }
    removed = added = 0
  }

  // Consume counts against both source sequences. Equal keys can have different raw text.
  for (const part of parts) {
    if (part.removed) removed += part.count
    else if (part.added) added += part.count
    else {
      flush()
      unifiedLength += part.count
      for (let i = 0; i < part.count; i++) {
        rows.push({ changed: false, original: left.cells[a++]!, modified: right.cells[b++]! })
      }
    }
  }
  flush()
  return { rows, summary, groups, unifiedLength }
}
