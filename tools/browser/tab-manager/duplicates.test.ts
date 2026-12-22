import { expect, it } from 'vitest'
import type { Browser } from 'wxt/browser'
import { groups } from './tab-manager'
import { detect, indexWindows, matches, safe, stats } from './duplicates'

const url = 'https://example.org/docs'
function tab(id: number, fields: Record<string, unknown> = {}) {
  return { id, index: id, windowId: 1, title: 'Docs', status: 'complete', url,
    active: false, pinned: false, audible: false, incognito: false, ...fields }
}
function win(tabs: ReturnType<typeof tab>[], fields = {}) {
  return { id: 1, incognito: false, type: 'normal', tabs, ...fields }
}
function read(...list: ReturnType<typeof win>[]) {
  const windows = list as Browser.windows.Window[]
  const index = indexWindows(windows)
  let id = 0
  return index ? detect(index, groups(windows, 0, new Map()), [], new Map(), () => ++id, new Map()) : []
}
const none = new Set<number>()

it.each([
  ['http://example.org/docs', url], [url, url + '/'], [url, url + '#intro'], [url, url + '?utm_source=a'],
  [url, 'https://example.org/Docs'], [url, 'https://example.org/%64ocs'], [url, 'https://www.example.org/docs'],
  [url + '?a=1&b=2', url + '?b=2&a=1'], [url + '?a=1', url + '?a=2'], [url + '#a', url + '#b'],
  ['http://localhost:3000/', 'http://localhost:3001/'], [url, 'https://example.org:443/docs'],
])('keeps exact browser URL distinctions %#', (a, b) => {
  expect(read(win([tab(1, { url: a }), tab(2, { url: b })]))).toEqual([])
})

it.each([undefined, '', 'invalid', 'https://', url + 'x'.repeat(8192), 'https://private@example.org/',
  'https://user:PRIVATE@example.org/', 'chrome://settings', 'edge://newtab', 'chrome-extension://id/dashboard.html',
  'data:text/plain,hello', 'blob:https://example.org/id', 'javascript:void(0)', 'file:///local', 'ftp://example.org/',
])('excludes unsupported addresses %#', url => {
  expect(read(win([tab(1, { url }), tab(2, { url })]))).toEqual([])
})

it.each([{ id: -1 }, { id: 2 }, { id: undefined }, { id: 0 }, { windowId: 2 }, { incognito: true },
  { pendingUrl: url }, { status: 'loading' }, { status: undefined }, { audible: undefined },
  { pinned: undefined }, { active: undefined }, { index: -1 },
])('excludes unsafe or incomplete metadata %#', fields => {
  expect(read(win([tab(1, fields), tab(2)]))).toEqual([])
})

it.each([{ id: -1 }, { incognito: true }, { type: 'popup' }, { type: 'devtools' }])('excludes window %#', fields => {
  expect(read(win([tab(1), tab(2)], fields))).toEqual([])
})

it.each(['http://localhost:3000/', 'http://192.168.1.1/', 'https://example.org/#/orders'])(
  'accepts committed addresses including discarded tabs %#', url => {
    const result = read(win([tab(1, { url }), tab(2, { url, discarded: true, status: 'unloaded' })]))
    expect(stats(result, none)).toEqual({ groups: 1, total: 2, extra: 1, available: 1, checked: 0 })
  })

it('rejects duplicate IDs, absent keep records and targeting the retained tab itself', () => {
  const windows = [win([tab(0), tab(1), tab(2)])] as Browser.windows.Window[]
  const index = indexWindows(windows)!
  const dashboard = index.tabs.get(0)
  const plan = { dashboard: 0, windowId: 1, retained: [tab(1)], targets: [tab(2)] }
  expect(safe(plan, 0, index, dashboard)).toBe(true)
  expect(safe({ ...plan, targets: [tab(2), tab(2)] }, 0, index, dashboard)).toBe(false)
  expect(safe({ ...plan, retained: [] }, 0, index, dashboard)).toBe(false)
  expect(safe({ ...plan, targets: [tab(1), tab(2)] }, 0, index, dashboard)).toBe(false)
})

it('separates identically displayed groups and searches only sanitized members', () => {
  const addresses = ['?token=PRIVATE', '?api_key=PRIVATE', '?code=PRIVATE', '#PRIVATE', '#PRIVATE2']
  const result = read(win(addresses.flatMap((suffix, i) => [
    tab(i * 2 + 1, { url: url + suffix, title: url + suffix }),
    tab(i * 2 + 2, { url: url + suffix, title: 'Fix login · Issue #123' }),
  ])))
  expect(new Set(result.map(g => g.id)).size).toBe(5)
  expect(JSON.stringify(result)).not.toContain('PRIVATE')
  expect(matches(result, 'PRIVATE')).toEqual([])
  for (const text of ['LOGIN', '#123', 'EXAMPLE.org', '/docs']) expect(matches(result, text)).toEqual(result)
})

it('calculates overall, protected and matching statistics separately', () => {
  expect(stats(read(), none)).toEqual({ groups: 0, total: 0, extra: 0, available: 0, checked: 0 })
  const result = read(win([tab(1, { title: 'First' }), tab(2), tab(3),
    tab(4, { url: url + '2', pinned: true }), tab(5, { url: url + '2', audible: true, mutedInfo: { muted: true } })]))
  expect(stats(result, new Set([1, 2, 4]))).toEqual({ groups: 2, total: 5, extra: 3, available: 2, checked: 1 })
  expect(stats(matches(result, 'first'), none)).toEqual({ groups: 1, total: 3, extra: 2, available: 2, checked: 0 })
  expect(stats([result[1]!], none).available).toBe(0)
})

it.each([
  [{ pinned: true }, { active: true }], [{ active: true }, { audible: true }], [{ audible: true }, {}],
])('prefers protected members across windows %#', (preferred, other) => {
  const result = read(win([tab(0), tab(1, other)]), win([tab(2, { windowId: 2, ...preferred })], { id: 2 }))
  expect(result[0]?.keep).toBe(2)
  expect(result[0]?.members[1]?.protection).toContain('Last tab')
})

it('uses dashboard window then stable tab index as tiebreakers', () => {
  const result = read(win([tab(1)]), win([tab(0, { windowId: 2 }), tab(3, { windowId: 2 }),
    tab(2, { windowId: 2 })], { id: 2 }))
  expect(result[0]?.members.map(m => m.tab.id)).toEqual([2, 3, 1])
  expect(result[0]?.keep).toBe(2)
})

it.each([10, 50, 100, 500, 1000])('groups and filters %i synthetic tabs across two windows', size => {
  for (const width of [1, 2, size]) {
    const tabs = Array.from({ length: size }, (_, i) => tab(i + 1, {
      url: url + Math.floor(i / width), windowId: i % 2 + 1, pinned: i % 7 === 0,
    }))
    const run = () => read(win(tabs.filter(t => t.windowId === 1)), win(tabs.filter(t => t.windowId === 2), { id: 2 }))
    const result = run()
    expect(stats(matches(result, 'DOCS'), none).extra).toBe(size - size / width)
    tabs[0]!.url = 'about:blank'
    expect(stats(run(), none).extra).toBe(Math.max(0, size - size / width - 1))
  }
})
