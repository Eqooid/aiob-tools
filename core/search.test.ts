import { expect, it } from 'vitest'
import { createToolRegistry, toolRegistry } from './registry/registry'
import { nameParts, paletteShortcut, searchDashboard, searchKey, selectedTool, shouldClearPopupSearch } from './search'
import { resolveTool, toolHash } from './dashboard'

const results = searchDashboard('')

it('selects the first match, wraps both ways and follows rapid consecutive moves', () => {
  const first = selectedTool(results)
  expect(first).toBe(results[0])
  const last = selectedTool(results, first?.id, -1)
  expect(last).toBe(results.at(-1))
  expect(selectedTool(results, last?.id, 1)).toBe(first)
  let current = first
  for (const item of results.slice(1)) {
    current = selectedTool(results, current?.id, 1)
    expect(current).toBe(item)
  }
  expect(selectedTool(results, current?.id, -1)).toBe(results.at(-2))
})

it('drops obsolete selection on filtering and safely handles zero or one result', () => {
  const one = searchDashboard('  GUId  ')
  const missing = searchDashboard('unknown-example')
  for (const step of [0, 1, -1] as const) {
    expect(selectedTool(one, 'json-formatter', step)?.id).toBe('uuid-generator')
    expect(selectedTool(missing, 'uuid-generator', step)).toBeUndefined()
  }
  expect(selectedTool(searchDashboard('  '))).toBe(results[0])
})

it('keeps action metadata and routes eligible matches through the existing dashboard', () => {
  const uuid = toolRegistry.getToolById('uuid-generator')
  expect(selectedTool(searchDashboard('guid'))?.quickAction).toBe(uuid?.quickAction)
  for (const tool of results) {
    expect(resolveTool(toolHash(tool.id))).toBe(tool)
  }
})

it.each([25, 50, 100])('filters %i similar definitions by eligibility without changing identity', size => {
  const definitions = Array.from({ length: size }, (_, i) => ({
    ...results[0]!,
    id: 'fixture-' + i,
    name: 'Shared ' + 'long'.repeat(80),
    description: 'private'.repeat(100),
    keywords: ['shared', 'overlap', 'item-' + i],
    interfaces: i === 1 ? ['popup'] as const : ['dashboard'] as const,
  }))
  const registry = createToolRegistry(definitions)
  const eligible = searchDashboard('SHARED', registry)
  expect(eligible).toEqual(definitions.filter((_, index) => index !== 1))
  expect(selectedTool(eligible, undefined, -1)).toBe(definitions.at(-1))
  expect(searchDashboard('overlap', registry)).toEqual(eligible)
  expect(searchDashboard('private', registry)).toEqual([])
  expect(searchDashboard('item-' + (size - 1), registry)).toEqual([definitions.at(-1)])
  expect(searchDashboard('', registry)).toEqual(eligible)
  expect(registry.getAllTools()).toEqual(definitions)
})

it.each([
  ['JSON', 'json', ['', 'JSON', '']],
  ['Formatter', '  FORM ', ['', 'Form', 'atter']],
  ['Base64', '', ['Base64']],
  ['UUID Generator', 'guid', ['UUID Generator']],
  ['Ab abAB', 'aB', ['', 'Ab', ' ', 'ab', '', 'AB', '']],
  ['猫 🧰', '🧰', ['猫 ', '🧰', '']],
  ['X <tag> /', '<tag>', ['X ', '<tag>', ' /']],
  ['A[(*+.?B', '[(*+.?', ['A', '[(*+.?', 'B']],
  ['a & b', '&', ['a ', '&', ' b']],
] as const)('segments %j for literal query %j', (name, query, expected) => {
  expect(nameParts(name, query)).toEqual(expected)
  expect(nameParts(name, query).join('')).toBe(name)
})

const key = {
  ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, isComposing: false, repeat: false,
}

const escape = { ...key, key: 'Escape', defaultPrevented: false }

it.each(['guid', '   '])('clears popup text %j on unmodified Escape', query => {
  expect(shouldClearPopupSearch(escape, query)).toBe(true)
})

it('leaves empty popup Escape to the browser while the palette still receives Escape', () => {
  expect(shouldClearPopupSearch(escape, '')).toBe(false)
  expect(searchKey(escape)).toBe('escape')
})

it.each(['defaultPrevented', 'isComposing', 'ctrlKey', 'altKey', 'metaKey', 'shiftKey'])(
  'leaves popup text alone when Escape has %s set',
  flag => expect(shouldClearPopupSearch({ ...escape, [flag]: true }, 'guid')).toBe(false),
)

it('keeps search and focus navigation keys out of popup clearing', () => {
  for (const value of ['ArrowUp', 'ArrowDown', 'Enter', 'Tab', ' ']) {
    expect(shouldClearPopupSearch({ ...escape, key: value }, 'guid')).toBe(false)
  }
})

it.each([
  ['ArrowDown', 'next'], ['ArrowUp', 'previous'], ['Enter', 'open'], ['Escape', 'escape'],
  ['Tab', undefined], [' ', undefined], ['ArrowRight', undefined],
])('handles %s only outside composition and text editing shortcuts', (value, action) => {
  const event = { ...key, key: value }
  expect(searchKey(event)).toBe(action)
  expect(searchKey({ ...event, isComposing: true })).toBeUndefined()
  expect(searchKey({ ...event, shiftKey: true })).toBeUndefined()
  expect(searchKey({ ...event, ctrlKey: true })).toBeUndefined()
})

it('allows repeated movement and ignores repeated activation', () => {
  expect(searchKey({ ...key, key: 'ArrowDown', repeat: true })).toBe('next')
  expect(searchKey({ ...key, key: 'Enter', repeat: true })).toBe('ignore')
})

it('recognizes only the dashboard shortcut outside composition', () => {
  const event = { ...key, key: 'k', ctrlKey: true }
  expect(paletteShortcut(event)).toBe(true)
  expect(paletteShortcut({ ...key, key: 'K', metaKey: true })).toBe(true)
  expect(paletteShortcut({ ...key, key: 'k' })).toBe(false)
  for (const modifier of ['shiftKey', 'altKey', 'metaKey', 'isComposing']) {
    expect(paletteShortcut({ ...event, [modifier]: true })).toBe(false)
  }
  for (const letter of 'cvxazyf') expect(paletteShortcut({ ...event, key: letter })).toBe(false)
})
