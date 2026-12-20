import { expect, it } from 'vitest'
import { updateWorkspace, type ToolWorkspaces } from '../../../core/workspace'
import { compare, normalize } from './compare'
import { empty, inputError, maxLines, pageRange, stats, summaryText, swap } from './text'

it.each([
  ['', 0], ['a', 1], ['a\n', 1], ['a\nb', 2], ['a\n\n', 2], ['\n', 1], ['\r\n\r\n', 2],
  ['a\rb', 2], ['a\r', 1], ['\t 🌙', 1],
] as const)('counts logical lines and Unicode code points in %j', (text, lines) => {
  expect(stats(text)).toEqual({ lines, characters: Array.from(text).length })
})

it.each([
  ['', '', 0, 0, 0],
  ['same', 'same', 0, 0, 0],
  ['A\r\nB\rC', 'A\nB\nC', 0, 0, 0],
  ['', 'A\n', 1, 1, 0],
  ['A\n', '', 1, 0, 1],
  ['', '\n\n', 1, 2, 0],
  ['\n\n', '', 1, 0, 2],
  ['A\nB\n', 'A\nC\n', 1, 1, 1],
  ['A\nB\nC\nD', 'A\nX\nY\nZ\nD', 1, 3, 2],
  ['A\nX\nY\nZ\nD', 'A\nB\nC\nD', 1, 2, 3],
  ['a\nb\nc\nd\ne', 'x\nb\nz\nd\ny', 3, 3, 3],
  ['a\nb', 'a\nx\ny\nb', 1, 2, 0],
  ['a\nx\ny\nb', 'a\nb', 1, 0, 2],
  ['Hello', 'hello', 1, 1, 1],
  ['\tfoo', ' foo', 1, 1, 1],
  ['a ', 'a', 1, 1, 1],
  [' a', 'a', 1, 1, 1],
  ['  ', '\t', 1, 1, 1],
  ['🌍\n日本語', '🌏\n日本語', 1, 1, 1],
  ['hello', 'hello\n', 1, 1, 1],
  ['hello\r\n', 'hello', 1, 1, 1],
  ['hello\n', 'hello\n\n\n', 1, 2, 0],
] as const)('summarizes fixture %#', (original, modified, changes, additions, deletions) => {
  expect(compare({ original, modified })?.summary).toEqual({ changes, additions, deletions })
})

it('aligns replacements within a region and leaves only unmatched cells blank', () => {
  const { rows } = compare({ original: 'A\nB\nC\nD', modified: 'A\nX\nY\nZ\nD' })!
  expect(rows.map(row => [row.original?.text, row.modified?.text, row.changed])).toEqual([
    ['A', 'A', false], ['B', 'X', true], ['C', 'Y', true], [undefined, 'Z', true], ['D', 'D', false],
  ])
  expect(rows[3]?.original).toBeNull()
  expect(rows[4]).toMatchObject({ original: { line: 4 }, modified: { line: 5 } })
})

it('distinguishes a real blank line from a placeholder and keeps final terminators', () => {
  expect(compare({ original: '\n', modified: '' })?.rows).toEqual([
    { original: { line: 1, text: '', terminated: true }, modified: null, changed: true },
  ])
  expect(compare({ original: 'a', modified: 'a\n' })?.rows).toEqual([
    { original: { line: 1, text: 'a', terminated: false }, modified: { line: 1, text: 'a', terminated: true }, changed: true },
  ])
})

it('reconstructs both documents across repeated lines, Unicode, empty lines and inert markup', () => {
  const fixtures = ['', 'a\nb\na\n', 'a\r\n\r\nb\ra', '\n\n', '☁\t \n', 'b\nb\na\nb\n',
    '<script>test()</script>\n<img src=x>\u202e', 'Server=test;Password=PRIVATE\n']
  for (const original of fixtures) for (const modified of fixtures) {
    const inputs = { original, modified }
    const { rows, summary } = compare(inputs)!
    expect(rows.every(row => row.original || row.modified)).toBe(true)
    for (const side of ['original', 'modified'] as const) {
      const cells = rows.flatMap(row => row[side] ?? [])
      expect(cells.map(c => c.line)).toEqual(cells.map((_, i) => i + 1))
      expect(cells.map(c => c.text + (c.terminated ? '\n' : '')).join('')).toBe(normalize(inputs[side]))
      expect(cells).toHaveLength(stats(inputs[side]).lines)
    }
    expect(rows.filter(r => r.changed && r.original)).toHaveLength(summary.deletions)
    expect(rows.filter(r => r.changed && r.modified)).toHaveLength(summary.additions)
    expect(rows.filter((r, i) => r.changed && !rows[i - 1]?.changed)).toHaveLength(summary.changes)
  }
})

it('checks UTF-8 boundaries before comparing without truncating long lines', () => {
  const original = '🌏'.repeat(262144)
  const modified = 'x'.repeat(1048576)
  expect(inputError({ original, modified })).toBeUndefined()
  expect(inputError({ original: original + '!', modified })).toMatch(/Original.*1 MiB/)
  expect(inputError({ original, modified: modified + '!' })).toMatch(/Modified.*1 MiB/)
  expect(compare({ original, modified })?.rows[0]?.modified?.text).toBe(modified)
})

it('accepts 20,000 terminated lines on either side and rejects one extra logical line', () => {
  const large = 'x\n'.repeat(maxLines)
  expect(inputError({ original: large, modified: large })).toBeUndefined()
  expect(inputError({ original: large + 'x', modified: '' })).toMatch(/Original.*20,000/)
  expect(inputError({ original: '', modified: large + '\n' })).toMatch(/Modified.*20,000/)
  expect(compare({ original: '', modified: large })?.summary.additions).toBe(maxLines)
  expect(compare({ original: large, modified: '' })?.summary.deletions).toBe(maxLines)
})

it('aborts high edit distance and accepts a subsequent small change', () => {
  const documents = { original: 'a\n'.repeat(2002), modified: 'b\n' }
  expect(compare(documents)).toBeUndefined()
  expect(documents.original).toHaveLength(4004)
  expect(compare({ ...documents, modified: documents.original + 'b' })?.summary.changes).toBe(1)
})

it('uses natural wording for summaries', () => {
  expect(summaryText({ changes: 0, additions: 0, deletions: 0 })).toBe('No differences found.')
  expect(summaryText({ changes: 1, additions: 2, deletions: 1 })).toBe('1 change · +2 additions · −1 deletion')
})

it.each([
  [0, 0, 0, 0, 0], [1, 0, 0, 1, 0], [250, 0, 0, 250, 0], [251, 1, 250, 251, 1],
  [20000, 79, 19750, 20000, 79], [251, 50, 250, 251, 1], [251, -1, 0, 250, 1],
])('bounds the rendered range %#', (total, page, start, end, last) => {
  expect(pageRange(total, page)).toEqual({ start, end, last })
})

it('retains a comparison while editing JSON and drops results on swap or clear', () => {
  const docs = { original: 'A\r\n', modified: ' B \n' }
  const state = { ...docs, result: compare(docs) }
  const drafts: Partial<ToolWorkspaces> = { 'text-diff': state }
  const other = updateWorkspace(drafts, 'json-formatter', { input: '', output: '' }, { input: '{}', output: '' })
  expect(other['text-diff']).toBe(state)
  const swapped = updateWorkspace(other, 'text-diff', empty, swap)
  expect(swapped['text-diff']).toEqual({ original: docs.modified, modified: docs.original })
  expect(updateWorkspace(swapped, 'text-diff', empty, empty)['json-formatter']).toBe(other['json-formatter'])
})
