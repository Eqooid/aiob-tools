import { expect, it } from 'vitest'
import { updateWorkspace, type ToolWorkspaces } from '../../../core/workspace'
import { compare } from './compare'
import { browse, length, neighbor, select, switchView, unifiedRows } from './presentation'
import { report } from './report'
import { defaults, draft, empty, pageRange, shortcut, summaryText, swap, type Options } from './text'

const all = { ignoreCase: true, ignoreWhitespace: true, ignoreEmptyLines: true }
const blanks = { ...defaults, ignoreEmptyLines: true }
const trim = { ...defaults, ignoreWhitespace: true }
const lower = { ...defaults, ignoreCase: true }
function diff(original: string, modified: string, options = defaults) {
  return compare({ original, modified, options })!
}

it.each(Array.from({ length: 8 }, (_, i) => i))('applies independent options in combination %i', mask => {
  const options = { ignoreCase: !!(mask & 1), ignoreWhitespace: !!(mask & 2), ignoreEmptyLines: !!(mask & 4) }
  expect(diff('Ä', 'ä', options).summary.changes).toBe(Number(!options.ignoreCase))
  expect(diff(' \tA\t ', 'A', options).summary.changes).toBe(Number(!options.ignoreWhitespace))
  expect(diff('\n\t\nA', 'A', options).summary.changes).toBe(Number(!options.ignoreEmptyLines))
  expect(diff(' \tHello\n\nTEST', 'hello\ntest', options).summary.changes === 0).toBe(mask === 7)
  expect(diff('a  b', 'a b', options).summary.changes).toBe(1)
})

it.each<[string, string, Options, number]>([
  ['a', 'a\n', defaults, 1], ['a', 'a\n', trim, 1], ['a', 'A\n', lower, 1],
  ['a', 'a\n', blanks, 0], ['a\n', 'a\n\n', blanks, 0], ['a', 'a\n\n', blanks, 0],
  [' A ', 'a\r\r\n\t', all, 0], ['', ' \t\n\n', blanks, 0], ['', '\t', trim, 1],
  ['\t\n  \nA', 'A', blanks, 0], ['\tA\n', 'A', all, 0], ['A B', 'AB', all, 1],
  ['I', 'i', lower, 0], ['İ', 'i', lower, 1], ['ß', 'SS', lower, 1],
  ['é', 'e', all, 1], ['é', 'e\u0301', all, 1], ['Δ 🌏', 'δ 🌏', lower, 0],
])('preserves comparison semantics %#', (a, b, options, changes) => {
  const result = diff(a, b, options)
  expect(result.summary.changes).toBe(changes)
  expect(result.groups).toHaveLength(changes)
})

it('maps duplicate normalized tokens back to both retained sequences', () => {
  const original = '\n  A\n\t\nb\nA\n\nc'
  const modified = 'a\n A \n\n B\nC\n'
  const result = diff(original, modified, all)
  const retained = (side: 'original' | 'modified') => result.rows.flatMap(row => {
    const c = row[side]
    return c ? [[c.line, c.text, c.terminated]] : []
  })
  expect(retained('original')).toEqual([[2, '  A', true], [4, 'b', true], [5, 'A', true], [7, 'c', false]])
  expect(retained('modified')).toEqual([[1, 'a', true], [2, ' A ', true], [4, ' B', true], [5, 'C', true]])
  expect(summaryText(diff('a', 'A', lower).summary, true)).toBe('No differences found with the current options.')
})

it.each([
  ['', 'a\n', ['+a']], ['a\n', '', ['-a']], ['a\n', 'a\n', [' a']],
  ['a\nb\nx\n', 'c\nx\n', ['-a', '-b', '+c', ' x']],
  ['a\nx\n', 'b\nc\nx\n', ['-a', '+b', '+c', ' x']],
  ['a\n\nb\n', 'a\nb\n', [' a', '-', ' b']],
  ['a', 'a\n', ['-a', '+a']], ['a\nb\na\n', 'a\nc\na\n', [' a', '-b', '+c', ' a']],
] as const)('expands ordered unified rows %#', (a, b, expected) => {
  const result = diff(a, b)
  const rows = Array.from(unifiedRows(result, 0, result.unifiedLength))
  expect(rows.map(row => (!row.changed ? ' ' : row.original ? '-' : '+') + (row.original ?? row.modified)!.text)).toEqual(expected)
  expect(rows.filter(row => row.changed && row.original)).toHaveLength(result.summary.deletions)
  expect(rows.filter(row => row.changed && row.modified)).toHaveLength(result.summary.additions)
  expect(result.groups).toHaveLength(result.summary.changes)
  for (const side of ['original', 'modified'] as const) {
    expect(rows.flatMap(row => row[side] ?? [])).toEqual(result.rows.flatMap(row => row[side] ?? []))
  }
})

it('keeps an unequal change spanning pages together and translates later indexes', () => {
  const result = diff('a\n'.repeat(300) + 'same\nx', 'b\n'.repeat(250) + 'same\ny')
  expect(result.groups).toEqual([
    { side: 0, unified: 0, removed: 300, added: 250 },
    { side: 301, unified: 551, removed: 1, added: 1 },
  ])
  expect(browse(result, 'unified', 1)).toEqual({ page: 1, active: 0 })
  expect(select(result, 'side', 1)).toEqual({ page: 1, active: 1 })
  expect(switchView(result, 'unified', select(result, 'side', 1))).toEqual({ page: 2, active: 1 })
  const middle = Array.from(unifiedRows(result, 250, 500))
  expect(middle).toHaveLength(250)
  expect(middle[49]?.original?.line).toBe(300)
  expect(middle[50]?.modified?.line).toBe(1)
  expect(middle[50]?.original).toBeNull()
  expect(report(result, defaults)).toContain('@@ -1,302 +1,252 @@')
})

it.each(['side', 'unified'] as const)('navigates sparse changes in %s', view => {
  const rows = Array.from({ length: 20000 }, (_, i) => String(i))
  const result = diff(rows.join('\n'), rows.map((s, i) => [23, 8519, 19799].includes(i) ? 'new' : s).join('\n'))
  const first = select(result, view, 0)
  expect(first).toEqual({ page: 0, active: 0 })
  expect(neighbor(result, view, first, -1)).toBeUndefined()
  const blank = browse(result, view, 12)
  expect(blank.active).toBeUndefined()
  expect(neighbor(result, view, blank, -1)).toBe(0)
  expect(neighbor(result, view, blank, 1)).toBe(1)
  const middle = select(result, view, 1)
  expect(middle.page).toBe(34)
  expect(neighbor(result, view, middle, 1)).toBe(2)
  const last = select(result, view, 2)
  expect(last.page).toBe(79)
  expect(neighbor(result, view, last, 1)).toBeUndefined()
  expect(neighbor(result, view, last, -1)).toBe(1)
  expect(pageRange(length(result, view), 999).end).toBe(view === 'side' ? 20000 : 20003)
  expect(report(result, defaults)?.match(/^@@/gm)).toHaveLength(3)
})

it('treats filtered arrays as empty or one-sided and preserves limits', () => {
  const ignored = ' \t\n'.repeat(20000)
  const large = 'X\n'.repeat(20000)
  expect(diff(ignored, ignored, all).rows).toEqual([])
  expect(diff(ignored, large, all).summary.additions).toBe(20000)
  expect(diff(large, ignored, all).summary.deletions).toBe(20000)
  expect(compare({ original: large, modified: 'Y\n'.repeat(20000), options: all })).toBeUndefined()
  const result = diff('a\n\nb\n', 'x\n \ny\n', blanks)
  expect(result.groups).toHaveLength(1)
  expect(result.summary.changes).toBe(1)
})

it('preserves position and options independently of other tools until invalidated', () => {
  const docs = { original: '\nA', modified: 'b' }
  const result = diff(docs.original, docs.modified, all)
  const state = { ...docs, result, options: all, view: 'unified' as const, position: select(result, 'unified', 0) }
  const workspaces: Partial<ToolWorkspaces> = { 'text-diff': state }
  expect(updateWorkspace(workspaces, 'json-formatter', { input: '', output: '' }, { input: '{}', output: '' })['text-diff']).toBe(state)
  for (const documents of [swap(state), empty, { ...docs, modified: 'new' }]) {
    expect(draft(state, documents)).toEqual({ ...documents, options: all, view: 'unified' })
  }
  expect(draft(state, state, defaults)).toEqual({ ...docs, options: defaults, view: 'unified' })
  const same = diff('a', 'a')
  expect(select(same, 'side', 0)).toEqual({ page: 0 })
  expect(neighbor(same, 'side', { page: 0 }, 1)).toBeUndefined()
  expect(report(same, defaults)).toBeUndefined()
})

const header = '--- Original\n+++ Modified\n'
const filteredHeader = '# Comparison options: Ignore empty lines\n# Ranges use filtered line numbers.\n' + header
const eof = '\\ No newline at end of file\n'

it.each([
  ['foo', 'foo\nbar\n', 1, 0, '@@ -1,1 +1,2 @@\n foo\n+bar\n'],
  ['foo\nbar\n', 'foo', 0, 1, '@@ -1,2 +1,1 @@\n foo\n-bar\n'],
  ['\nfoo', 'foo\n\t\nbar', 1, 0, '@@ -1,1 +1,2 @@\n foo\n+bar\n' + eof],
  ['foo\n \nbar', '\nfoo', 0, 1, '@@ -1,2 +1,1 @@\n foo\n-bar\n' + eof],
  ['\n\n\t', 'bar', 1, 0, '@@ -0,0 +1,1 @@\n+bar\n' + eof],
  ['foo', '\t\n \n', 0, 1, '@@ -1,1 +0,0 @@\n-foo\n' + eof],
  ['foo', 'bar', 1, 1, '@@ -1,1 +1,1 @@\n-foo\n' + eof + '+bar\n' + eof],
  ['foo\nend', 'bar\nend', 1, 1, '@@ -1,2 +1,2 @@\n-foo\n+bar\n end\n'],
  ['foo\nend', 'bar\nend\n\n\t\n', 1, 1, '@@ -1,2 +1,2 @@\n-foo\n+bar\n end\n'],
] as const)('marks only changed unterminated lines in filtered reports %#', (a, b, additions, deletions, body) => {
  const result = diff(a, b, blanks)
  expect(result.summary).toEqual({ changes: 1, additions, deletions })
  expect(report(result, blanks)).toBe(filteredHeader + body)
})

it.each([
  ['a\n', 'a', '@@ -1,1 +1,1 @@\n-a\n+a\n' + eof],
  ['a', 'b', '@@ -1,1 +1,1 @@\n-a\n' + eof + '+b\n' + eof],
  ['a\n', 'b', '@@ -1,1 +1,1 @@\n-a\n+b\n' + eof],
  ['a', 'b\n', '@@ -1,1 +1,1 @@\n-a\n' + eof + '+b\n'],
  ['', 'a', '@@ -0,0 +1,1 @@\n+a\n' + eof],
  ['a', '', '@@ -1,1 +0,0 @@\n-a\n' + eof],
  ['a\n', 'a\n\n', '@@ -1,1 +1,2 @@\n a\n+\n'],
  ['a\n\n\n', 'a\n', '@@ -1,3 +1,1 @@\n a\n-\n-\n'],
  ['a\nend', 'b\nend', '@@ -1,2 +1,2 @@\n-a\n+b\n end\n' + eof],
])('preserves default EOF markers and hunk counts %#', (a, b, body) => {
  expect(report(diff(a, b), defaults)).toBe(header + body)
})

it.each([
  defaults, lower, trim, { ...lower, ignoreWhitespace: true },
  blanks, { ...blanks, ignoreCase: true }, { ...blanks, ignoreWhitespace: true }, all,
])('keeps source context and EOF semantics for option combination %#', options => {
  const context = (options.ignoreWhitespace ? '  ' : '') + (options.ignoreCase ? 'Alpha' : 'alpha')
  const result = diff('a  b\n' + context, 'a b\nalpha\n', options)
  const filtered = options.ignoreEmptyLines
  const count = filtered ? 1 : 2
  expect(result.summary).toEqual({ changes: 1, additions: count, deletions: count })
  const body = filtered ? '-a  b\n+a b\n ' + context + '\n' : '-a  b\n-' + context + '\n' + eof + '+a b\n+alpha\n'
  expect(report(result, options)?.endsWith(header + '@@ -1,2 +1,2 @@\n' + body)).toBe(true)
})

it('keeps filtered context and byte accounting accurate across distant pages', () => {
  const gap = 'same\n'.repeat(250)
  const result = diff('old\n' + gap + '🌏', 'new\n' + gap + '🌏\n\n追加', blanks)
  expect(result.summary).toEqual({ changes: 2, additions: 2, deletions: 1 })
  const expected = filteredHeader + '@@ -1,4 +1,4 @@\n-old\n+new\n' + ' same\n'.repeat(3) +
    '@@ -250,3 +250,4 @@\n same\n same\n 🌏\n+追加\n' + eof
  const bytes = new TextEncoder().encode(expected).length
  expect(report(result, blanks, bytes)).toBe(expected)
  expect(report(result, blanks, bytes - 1)).toBeUndefined()
})

it.each([['a', 'a\n'], ['a\n', 'a\n\n'], ['\t\n ', '\n']])('omits reports for equivalent filtered inputs %#', (a, b) => {
  expect(report(diff(a, b, blanks), blanks)).toBeUndefined()
})

it.each([
  ['', 'a\n', '@@ -0,0 +1,1 @@\n+a\n'],
  ['a\n', '', '@@ -1,1 +0,0 @@\n-a\n'],
  ['a', 'a\n', '@@ -1,1 +1,1 @@\n-a\n\\ No newline at end of file\n+a\n'],
  ['a\nb\n', 'a\n\nb\n', '@@ -1,2 +1,3 @@\n a\n+\n b\n'],
])('copies exact unified coordinates %#', (a, b, expected) => {
  expect(report(diff(a, b), defaults)).toBe(header + expected)
})

it.each([5, 6, 7])('merges context windows with %i unchanged lines when adjacent or overlapping', gap => {
  const middle = 'm\n'.repeat(gap)
  const result = diff('a\n' + middle + 'c\n', 'b\nextra\n' + middle + 'd\n')
  const output = report(result, defaults)!
  expect(output.match(/^@@/gm)).toHaveLength(gap <= 6 ? 1 : 2)
  if (gap === 7) {
    expect(output).toContain('@@ -1,4 +1,5 @@')
    expect(output).toContain('@@ -6,4 +7,4 @@')
    expect(output.match(/^ m$/gm)).toHaveLength(6)
  }
})

it('discloses options, filtered coordinates, original context and exact UTF-8 limit', () => {
  const result = diff('\n  Ä\n\n😃\n', 'ä\n\t\n新\n', all)
  const output = report(result, all)!
  expect(output).toBe('# Comparison options: Ignore case, Ignore leading/trailing whitespace, Ignore empty lines\n' +
    '# Ranges use filtered line numbers.\n' + header + '@@ -1,2 +1,2 @@\n   Ä\n-😃\n+新\n')
  const bytes = new TextEncoder().encode(output).length
  expect(report(result, all, bytes)).toBe(output)
  expect(report(result, all, bytes - 1)).toBeUndefined()
})

const key = { key: 'Enter', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false, repeat: false, isComposing: false, defaultPrevented: false }
it.each([{ repeat: true }, { isComposing: true }, { defaultPrevented: true }, { shiftKey: true }, { key: 'k' }, { key: 'c' }, { key: 'F7' }])('leaves unrelated key event %# alone', change => {
  expect(shortcut({ ...key, ...change }, false, false)).toBeUndefined()
})

it('scopes comparison and navigation shortcuts to mode and respects overlays', () => {
  expect(shortcut(key, false, false)).toBe('compare')
  expect(shortcut({ ...key, ctrlKey: false, metaKey: true }, false, false)).toBe('compare')
  expect(shortcut(key, false, true)).toBeUndefined()
  expect(shortcut(key, true, false)).toBeUndefined()
  const next = { ...key, key: 'j', ctrlKey: false, altKey: true }
  expect(shortcut(next, true, false)).toBe(1)
  expect(shortcut({ ...next, key: 'k' }, true, false)).toBe(-1)
  expect(shortcut(next, false, false)).toBeUndefined()
  expect(shortcut(next, true, true)).toBeUndefined()
})
