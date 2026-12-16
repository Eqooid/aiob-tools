import { Braces, Globe, KeyRound } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { createToolRegistry, toolRegistry } from './registry'
import type { ToolDefinition } from './types'

const formatter: ToolDefinition = {
  id: 'json-formatter',
  name: 'JSON Formatter',
  description: 'Indent structured data.',
  category: 'developer',
  icon: Braces,
  keywords: ['json', 'format', 'Minify'],
  interfaces: ['dashboard'],
}

const tabs: ToolDefinition = {
  id: 'tab-list',
  name: 'Tab List',
  description: 'List open tabs.',
  category: 'browser',
  icon: Globe,
  keywords: [],
  interfaces: ['popup'],
}

const decoder: ToolDefinition = {
  id: 'jwt-decoder',
  name: 'JWT Decoder',
  description: 'Read token claims.',
  category: 'developer',
  icon: KeyRound,
  keywords: ['token', 'json'],
  interfaces: ['popup', 'dashboard'],
}

const tools = [formatter, tabs, decoder]
const registry = createToolRegistry(tools)

it('has no production tools in T02', () => {
  expect(toolRegistry.getAllTools()).toEqual([])
})

describe('registration and lookup', () => {
  it('accepts an empty collection', () => {
    const empty = createToolRegistry([])
    expect(empty.getAllTools()).toEqual([])
    expect(empty.getToolById('missing')).toBeUndefined()
    expect(empty.searchTools('json')).toEqual([])
  })

  it('preserves registration order independently of later input changes', () => {
    const input = [...tools]
    const snapshot = createToolRegistry(input)
    input.reverse()
    expect(snapshot.getAllTools()).toEqual([formatter, tabs, decoder])
  })

  it('protects the registry from writes through returned arrays', () => {
    const snapshot = createToolRegistry(tools)
    for (const result of [
      snapshot.getAllTools(),
      snapshot.searchTools(''),
      snapshot.searchTools('json'),
      snapshot.getToolsByCategory('developer'),
      snapshot.getToolsByInterface('dashboard'),
    ]) {
      Reflect.set(result, 0, tabs)
      expect(snapshot.getAllTools()).toEqual([formatter, tabs, decoder])
    }
  })

  it('finds the exact ID', () => {
    expect(registry.getToolById('tab-list')).toEqual(tabs)
  })

  it.each(['missing', 'TAB-LIST', 'tab', ' tab-list '])('rejects nonmatching ID "%s"', id => {
    expect(registry.getToolById(id)).toBeUndefined()
  })

  it('identifies the conflicting ID during creation', () => {
    expect(() => createToolRegistry([...tools, { ...tabs, id: formatter.id }]))
      .toThrow('Duplicate tool ID: json-formatter')
  })
})

describe('discovery in registration order', () => {
  it('filters by category', () => {
    expect(registry.getToolsByCategory('browser')).toEqual([tabs])
    expect(registry.getToolsByCategory('developer')).toEqual([formatter, decoder])
    expect(registry.getToolsByCategory('media')).toEqual([])
  })

  it('includes shared tools once per supported interface', () => {
    expect(registry.getToolsByInterface('popup')).toEqual([tabs, decoder])
    expect(registry.getToolsByInterface('dashboard')).toEqual([formatter, decoder])
    expect(registry.getToolsByInterface('sidepanel')).toEqual([])
  })
})

describe('search', () => {
  it.each(['JSON Formatter', 'form', 'FORMATTER', 'FoRm', '  form', 'form  ', 'minify', 'MINI'])(
    'matches names and keywords for "%s"',
    query => {
      expect(registry.searchTools(query)).toEqual([formatter])
    },
  )

  it('returns each match once in registration order', () => {
    expect(registry.searchTools('json')).toEqual([formatter, decoder])
  })

  it.each(['', '  \t\n'])('returns all tools for %j', query => {
    expect(registry.searchTools(query)).toEqual([formatter, tabs, decoder])
  })

  it.each(['unknown', 'indent', 'tab-list', '.*'])('ignores nonmatches for "%s"', query => {
    expect(registry.searchTools(query)).toEqual([])
  })

  it('leaves the original definitions and their order intact', () => {
    const before = tools.map(tool => ({
      ...tool,
      keywords: [...tool.keywords],
      interfaces: [...tool.interfaces],
    }))
    registry.searchTools('  MINI  ')
    expect(tools).toEqual(before)
  })
})
