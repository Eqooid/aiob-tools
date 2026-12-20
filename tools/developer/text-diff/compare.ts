import { diffLines } from 'diff'
import { maxLines, type Cell, type DiffResult, type Documents, type Row } from './text'

export function normalize(text: string) {
  return text.replace(/\r\n?/g, '\n')
}

// One-sided diffs only need insertions or deletions, even at the line limit.
export function compare({ original, modified }: Documents): DiffResult | undefined {
  const parts = diffLines(normalize(original), normalize(modified), {
    maxEditLength: original && modified ? 2000 : maxLines,
    timeout: 1000,
  })
  if (!parts) return undefined

  const rows: Row[] = []
  const summary = { changes: 0, additions: 0, deletions: 0 }
  let left = 0
  let right = 0
  let removed: Cell[] = []
  let added: Cell[] = []

  function flush() {
    if (!removed.length && !added.length) return
    summary.changes++
    summary.deletions += removed.length
    summary.additions += added.length
    for (let i = 0; i < Math.max(removed.length, added.length); i++) {
      rows.push({ changed: true, original: removed[i] ?? null, modified: added[i] ?? null })
    }
    removed = []
    added = []
  }

  for (const part of parts) {
    if (!part.added && !part.removed) flush()
    // A terminal LF belongs to its line and never creates a phantom row.
    let start = 0
    while (start < part.value.length) {
      const end = part.value.indexOf('\n', start)
      const terminated = end !== -1
      const text = part.value.slice(start, terminated ? end : undefined)
      if (part.removed) removed.push({ line: ++left, text, terminated })
      else if (part.added) added.push({ line: ++right, text, terminated })
      else rows.push({
        changed: false,
        original: { line: ++left, text, terminated },
        modified: { line: ++right, text, terminated },
      })
      if (!terminated) break
      start = end + 1
    }
  }
  flush()
  return { rows, summary }
}
