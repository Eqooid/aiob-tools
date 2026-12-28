import { Braces, Globe, KeyRound } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { createToolRegistry, toolRegistry } from './registry'
import type { ToolDefinition } from './types'
import { catalogHash, resolveTool } from '../dashboard'
import { searchCatalog, searchDashboard } from '../search'

it('routes Image Extractor search matches to the panel shortcut only', () => {
  const tool = toolRegistry.getToolById('image-extractor')!
  expect(tool).toMatchObject({ category: 'content', interfaces: ['sidepanel'], panelShortcut: true })
  for (const keyword of ['IMG', 'photo', 'resolution', 'srcset', 'avif']) expect(searchCatalog(keyword)).toContain(tool)
  expect(catalogHash(tool.id)).toBe('#panel/image-extractor')
  expect(resolveTool('#tool/image-extractor')).toBeUndefined()
})

it('discovers Link Extractor through a Content Tools shortcut without mounting it in the dashboard', () => {
  const tool = toolRegistry.getToolById('link-extractor')!
  expect(tool.interfaces).toEqual(['sidepanel'])
  expect(toolRegistry.getToolsByCategory('content')).toContain(tool)
  for (const term of ['HREF', 'hyperlink', 'internal', 'download', 'content', 'anchor']) {
    expect(searchCatalog(term)).toContain(tool)
  }
  expect(catalogHash(tool.id)).toBe('#panel/link-extractor')
  expect(resolveTool('#tool/link-extractor')).toBeUndefined()
})

it('discovers Regex Tester as a dashboard-only developer tool', () => {
  const tool = toolRegistry.getToolById('regex-tester')
  expect(tool).toMatchObject({ name: 'Regex Tester', category: 'developer', interfaces: ['dashboard'] })
  expect(toolRegistry.getToolsByCategory('developer')).toContain(tool)
  expect(resolveTool('#tool/regex-tester')).toBe(tool)
  for (const term of ['regexp', 'regular expression', 'pattern', 'match', 'capture group',
    'replace', 'substitution', 'javascript', 'validation']) expect(searchDashboard(term)).toContain(tool)
})

it('discovers Timestamp Converter as a dashboard-only developer tool', () => {
  const tool = toolRegistry.getToolById('timestamp-converter')
  expect(tool).toMatchObject({ name: 'Timestamp Converter', category: 'developer', interfaces: ['dashboard'] })
  expect(toolRegistry.getToolsByCategory('developer')).toContain(tool)
  expect(resolveTool('#tool/timestamp-converter')).toBe(tool)
  for (const term of ['epoch', 'unix', 'ISO 8601', '.NET', 'dotnet', 'ticks', 'time zone', 'timezone', 'microseconds',
    'nanoseconds', 'time converter', 'date converter', 'UTC', 'GMT']) expect(searchDashboard(term)).toContain(tool)
})

it('discovers the dashboard URL editor in Network and through global search', () => {
  const tool = toolRegistry.getToolById('url-parser')
  expect(tool).toMatchObject({ name: 'URL Parser & Query Editor', category: 'network', interfaces: ['dashboard'] })
  expect(toolRegistry.getToolsByCategory('network')).toContain(tool)
  expect(resolveTool('#tool/url-parser')).toBe(tool)
  for (const query of ['URL', 'uri', 'query editor', 'query string', 'query parameters', 'url builder',
    'url encode', 'url decode', 'percent encoding', 'redirect uri', 'url components']) {
    expect(searchDashboard(query)).toContain(tool)
  }
})

it('exposes Tab Manager through Browser Tools and dashboard discovery only', () => {
  const tool = toolRegistry.getToolById('tab-manager')
  expect(tool).toMatchObject({ name: 'Tab Manager', category: 'browser', interfaces: ['dashboard'] })
  expect(toolRegistry.getToolsByCategory('browser')).toContain(tool)
  expect(toolRegistry.getToolsByCategory('developer')).not.toContain(tool)
  expect(toolRegistry.getToolsByInterface('sidepanel')).not.toContain(tool)
  expect(resolveTool('#tool/tab-manager')).toBe(tool)
  for (const term of ['tabs', 'switch', 'mute', 'pin', 'browser', 'windows']) expect(searchDashboard(term)).toContain(tool)
})

it.each(['duplicate', 'duplicates', 'duplicate tabs', 'find duplicates', 'duplicate detector', 'cleanup tabs'])(
  'finds Tab Manager for "%s"', term => {
    expect(searchDashboard(term)).toContain(toolRegistry.getToolById('tab-manager'))
  },
)

it('discovers Text Diff through dashboard search and keeps its editor dashboard-only', () => {
  const tool = toolRegistry.getToolById('text-diff')
  expect(tool).toMatchObject({ name: 'Text Diff', category: 'developer', interfaces: ['dashboard'], loadComponent: expect.any(Function) })
  expect(resolveTool('#tool/text-diff')).toBe(tool)
  expect(toolRegistry.getToolsByInterface('sidepanel')).not.toContain(tool)
  for (const query of ['diff', 'Compare', 'original', 'modified', 'configuration']) {
    expect(searchDashboard(query)).toContain(tool)
  }
})

it('keeps Page Inspector exclusive to the Side Panel', () => {
  const tool = toolRegistry.getToolById('page-inspector')
  expect(tool).toMatchObject({ category: 'inspector', interfaces: ['sidepanel'] })
  expect(toolRegistry.getToolsByInterface('sidepanel')).toContain(tool)
  expect(searchDashboard('')).not.toContain(tool)
  expect(resolveTool('#tool/page-inspector')).toBeUndefined()
})

const loadComponent = async () => ({ default: () => null })

const formatter: ToolDefinition = {
  id: 'json-formatter',
  name: 'JSON Formatter',
  description: 'Indent structured data.',
  category: 'developer',
  icon: Braces,
  loadComponent,
  keywords: ['json', 'format', 'Minify'],
  interfaces: ['dashboard'],
}

const tabs: ToolDefinition = {
  id: 'tab-list',
  name: 'Tab List',
  description: 'List open tabs.',
  category: 'browser',
  icon: Globe,
  loadComponent,
  keywords: [],
  interfaces: ['popup'],
}

const decoder: ToolDefinition = {
  id: 'jwt-decoder',
  name: 'JWT Decoder',
  description: 'Read token claims.',
  category: 'developer',
  icon: KeyRound,
  loadComponent,
  keywords: ['token', 'json'],
  interfaces: ['popup', 'dashboard'],
}

const tools = [formatter, tabs, decoder]
const registry = createToolRegistry(tools)

it('discovers UUID Generator and exposes its optional quick action', () => {
  const tool = toolRegistry.getToolById('uuid-generator')
  expect(tool).toMatchObject({
    id: 'uuid-generator', name: 'UUID Generator', category: 'developer', interfaces: ['dashboard'],
    loadComponent: expect.any(Function),
    quickAction: { label: 'Generate and copy UUID v4', execute: expect.any(Function) },
  })
  for (const query of ['UUID', 'GUID', 'uuid v7', 'correlation id', 'identifier']) {
    expect(toolRegistry.searchTools(query)).toContain(tool)
  }
  for (const id of ['json-formatter', 'jwt-decoder', 'base64-converter']) {
    expect(toolRegistry.getToolById(id)?.quickAction).toBeUndefined()
  }
})

it('discovers the dashboard Base64 converter by name and keywords', () => {
  const tool = toolRegistry.getToolById('base64-converter')
  expect(tool).toMatchObject({
    id: 'base64-converter',
    name: 'Base64 Encoder/Decoder',
    category: 'developer',
    interfaces: ['dashboard'],
    loadComponent: expect.any(Function),
  })
  expect(toolRegistry.getToolsByCategory('developer')).toContain(tool)
  expect(toolRegistry.getToolsByInterface('dashboard')).toContain(tool)
  for (const query of ['Base64', 'Base64URL', 'utf-8', 'converter']) {
    expect(toolRegistry.searchTools(query)).toContain(tool)
  }
})

it('registers JWT Decoder for dashboard execution and discovery', () => {
  const tool = toolRegistry.getToolById('jwt-decoder')
  expect(tool).toMatchObject({
    id: 'jwt-decoder',
    name: 'JWT Decoder',
    category: 'developer',
    interfaces: ['dashboard'],
    icon: KeyRound,
    loadComponent: expect.any(Function),
  })
  expect(toolRegistry.getToolsByCategory('developer')).toContain(tool)
  expect(toolRegistry.getToolsByInterface('dashboard')).toContain(tool)
  for (const query of ['JWT Decoder', 'Bearer', 'claims', 'JSON web token']) {
    expect(toolRegistry.searchTools(query)).toContain(tool)
  }
})

it('registers JSON Formatter for dashboard execution', () => {
  const tool = toolRegistry.getToolById('json-formatter')
  expect(tool).toMatchObject({
    id: 'json-formatter',
    name: 'JSON Formatter',
    description: 'Format, minify, and validate JSON.',
    category: 'developer',
    icon: Braces,
    interfaces: ['dashboard'],
    loadComponent: expect.any(Function),
  })
  expect(toolRegistry.getToolsByCategory('developer')).toContain(tool)
  expect(toolRegistry.getToolsByInterface('dashboard')).toContain(tool)
})

it.each(['JSON Formatter', 'beautify', 'pretty print'])('discovers JSON Formatter via %s', query => {
  expect(toolRegistry.searchTools(query)).toContain(toolRegistry.getToolById('json-formatter'))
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
