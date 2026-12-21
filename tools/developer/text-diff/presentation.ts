import { pageRange, pageSize, type DiffResult, type Group, type Position, type Row, type View } from './text'

export function length(result: DiffResult, view: View) {
  return view === 'side' ? result.rows.length : result.unifiedLength
}

export function end(group: Group, view: View) {
  return view === 'side' ? group.side + Math.max(group.removed, group.added)
    : group.unified + group.removed + group.added
}

// Find the first group intersecting or following a presentation row.
function lowerBound(groups: Group[], view: View, row: number) {
  let low = 0
  let high = groups.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if (end(groups[mid]!, view) <= row) low = mid + 1
    else high = mid
  }
  return low
}

export function select(result: DiffResult, view: View, index: number): Position {
  const group = result.groups[index]
  return group ? { active: index, page: Math.floor(group[view] / pageSize) } : { page: 0 }
}

export function browse(result: DiffResult, view: View, page: number): Position {
  const range = pageRange(length(result, view), page)
  const index = lowerBound(result.groups, view, range.start)
  const group = result.groups[index]
  return { page: range.start / pageSize, active: group && group[view] < range.end ? index : undefined }
}

export function neighbor(result: DiffResult, view: View, position: Position, step: -1 | 1) {
  const index = position.active === undefined
    ? lowerBound(result.groups, view, position.page * pageSize) + (step < 0 ? -1 : 0)
    : position.active + step
  return result.groups[index] ? index : undefined
}

export function switchView(result: DiffResult, view: View, position: Position): Position {
  const from = view === 'side' ? 'unified' : 'side'
  if (position.active !== undefined) return select(result, view, position.active)
  // A context row has the same distance to the next group in either view.
  const row = position.page * pageSize
  const next = result.groups[lowerBound(result.groups, from, row)]
  const offset = next ? next[view] - next[from] : length(result, view) - length(result, from)
  return browse(result, view, Math.floor((row + offset) / pageSize))
}

// Expand only the requested window. All cells still refer to the shared result.
export function* unifiedRows(result: DiffResult, start: number, stop: number): Generator<Row> {
  let index = lowerBound(result.groups, 'unified', start)
  for (let i = start; i < stop; i++) {
    const group = result.groups[index]
    if (!group || i < group.unified) {
      const offset = group ? group.unified - group.side : result.unifiedLength - result.rows.length
      yield result.rows[i - offset]!
    } else {
      const j = i - group.unified
      if (j < group.removed) {
        yield { changed: true, original: result.rows[group.side + j]!.original, modified: null }
      } else {
        yield { changed: true, original: null, modified: result.rows[group.side + j - group.removed]!.modified }
      }
      if (i + 1 === end(group, 'unified')) index++
    }
  }
}
