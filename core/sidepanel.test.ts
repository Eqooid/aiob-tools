import { expect, it } from 'vitest'
import { createToolRegistry } from './registry/registry'
import type { ToolDefinition } from './registry/types'
import { searchKey, selectedTool } from './search'
import { defaultPanelTool, panelGroups, panelTool, panelTools } from './sidepanel'
import { catalogTools } from './dashboard'

const inspector = panelTool('page-inspector')!
const extractor = panelTool('link-extractor')!
const images = panelTool('image-extractor')!
const future: ToolDefinition = {
  ...extractor, id: 'future-panel', name: 'Future panel', category: 'inspector',
  interfaces: ['dashboard', 'sidepanel'], keywords: ['sheet'],
}
const registry = createToolRegistry([
  inspector, { ...future, id: 'popup', interfaces: ['popup'] }, extractor,
  { ...future, id: 'dashboard', interfaces: ['dashboard'] }, future,
])

it('uses registry order with stable tool identities and existing catalog eligibility', () => {
  expect(panelTools).toEqual([inspector, extractor, images])
  expect(panelTool('missing')).toBeUndefined()
  expect(panelTool('regex-tester')).toBeUndefined()
  expect(catalogTools).toContain(extractor)
  expect(catalogTools).not.toContain(inspector)
})

it('prefers the configured default and falls back to the first available tool or none', () => {
  expect(defaultPanelTool([extractor, inspector])).toBe(inspector)
  expect(defaultPanelTool([future, extractor])).toBe(future)
  expect(defaultPanelTool([])).toBeUndefined()
  expect(panelGroups('', createToolRegistry([]))).toEqual([])
})

it('groups future panel and multi-interface definitions in first-category order', () => {
  expect(panelGroups('  ', registry)).toEqual([
    ['inspector Tools', [inspector, future]], ['content Tools', [extractor]],
  ])
  expect(panelGroups('inspector', registry)).toEqual([['inspector Tools', [inspector, future]]])
  expect(panelGroups('sheet', registry)).toEqual([['inspector Tools', [future]]])
  expect(panelGroups('unknown', registry)).toEqual([])
})

it.each(['Link Extractor', ' TRACT ', 'HREF', 'content tools'])('matches %s without changing the default', query => {
  const tools = query === ' TRACT ' || query === 'content tools' ? [extractor, images] : [extractor]
  expect(panelGroups(query)).toEqual([['content Tools', tools]])
  expect(defaultPanelTool()).toBe(inspector)
})

it('navigates only options across groups, resets stale highlights and handles empty matches', () => {
  const items = panelGroups('', registry).flatMap(([, group]) => group)
  expect(selectedTool(items, future.id, 1)).toBe(extractor)
  expect(selectedTool(items, inspector.id, -1)).toBe(extractor)
  expect(selectedTool(items, extractor.id, 1)).toBe(inspector)
  expect(selectedTool([future], extractor.id)).toBe(future)
  expect(selectedTool([], future.id, 1)).toBeUndefined()
})

it('keeps composition and browser shortcuts out of selection', () => {
  const enter = { key: 'Enter', repeat: false, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, isComposing: false }
  expect(searchKey(enter)).toBe('open')
  expect(searchKey({ ...enter, isComposing: true })).toBeUndefined()
  expect(searchKey({ ...enter, key: 'ArrowDown', altKey: true })).toBeUndefined()
  expect(searchKey({ ...enter, key: 'Escape' })).toBe('escape')
})
