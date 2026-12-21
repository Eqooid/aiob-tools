import { end, unifiedRows } from './presentation'
import { labels, optionKeys, type DiffResult, type Options } from './text'

const maxBytes = 4 * 1024 * 1024

export function report(result: DiffResult, options: Options, limit = maxBytes) {
  if (!result.groups.length) return
  const output: string[] = []
  const encoder = new TextEncoder()
  let bytes = 0
  function append(chunk: string) {
    bytes += encoder.encode(chunk).length
    if (bytes > limit) return false
    output.push(chunk)
    return true
  }

  const enabled = optionKeys.filter(key => options[key])
  if (enabled.length) append('# Comparison options: ' + enabled.map(key => labels[key]).join(', ') + '\n')
  if (options.ignoreEmptyLines) append('# Ranges use filtered line numbers.\n')
  append('--- Original\n+++ Modified\n')

  // Unified offsets include both sides of replacements. Subtract earlier
  // additions or deletions to recover each document's logical coordinates.
  let additions = 0
  let deletions = 0
  let i = 0
  while (i < result.groups.length) {
    const start = Math.max(0, result.groups[i]!.unified - 3)
    const left = start - additions
    const right = start - deletions
    let stop: number
    do {
      const group = result.groups[i++]!
      additions += group.added
      deletions += group.removed
      stop = Math.min(result.unifiedLength, end(group, 'unified') + 3)
    } while (i < result.groups.length && result.groups[i]!.unified - 3 <= stop)
    const oldCount = stop - additions - left
    const newCount = stop - deletions - right
    append('@@ -' + (left + Number(oldCount > 0)) + ',' + oldCount +
      ' +' + (right + Number(newCount > 0)) + ',' + newCount + ' @@\n')
    for (const row of unifiedRows(result, start, stop)) {
      const cell = row.original ?? row.modified!
      const marker = !row.changed ? ' ' : row.original ? '-' : '+'
      if (!append(marker + cell.text + '\n')) return
      // Filtered context matches independently of either source line's terminator.
      const showEof = !cell.terminated && (row.changed || !options.ignoreEmptyLines)
      if (showEof && !append('\\ No newline at end of file\n')) return
    }
  }
  return output.join('')
}
