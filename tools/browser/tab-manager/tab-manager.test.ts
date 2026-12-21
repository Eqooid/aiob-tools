import { expect, it } from 'vitest'
import type { Browser } from 'wxt/browser'
import { address, filter, groups, validId } from './tab-manager'

const tab = { id: 1, windowId: 1, index: 0, incognito: false, active: true, url: 'https://example.com/path' }
const win = { id: 1, type: 'normal', focused: true, incognito: false, tabs: [tab] }
function snapshot(windows: unknown[], labels = new Map<number, number>()) {
  return groups(windows as Browser.windows.Window[], 1, labels)
}

it.each([-1, 2.1, Infinity, NaN, undefined])('rejects invalid identity %#', id => expect(validId(id)).toBe(false))

it.each([
  ['https://PRIVATE:PRIVATE@example.com/orders/123?token=PRIVATE#PRIVATE', 'example.com', 'https://example.com/orders/123'],
  ['http://localhost:8080/api/users?authorization=PRIVATE', 'localhost:8080', 'http://localhost:8080/api/users'],
  ['http://127.0.0.1:9000/#PRIVATE', '127.0.0.1:9000', 'http://127.0.0.1:9000/'],
  ['https://[::1]/a%20b?PRIVATE', '[::1]', 'https://[::1]/a%20b'],
  ['https://PR%49VATE@example.com?PRIVATE', 'example.com', 'https://example.com/'],
])('keeps safe HTTP fields %#', (raw, host, path) => {
  expect(address(raw)).toEqual({ host, path })
  const data = snapshot([{ ...win, tabs: [{ ...tab, id: 2, url: raw, title: raw }] }])
  expect(JSON.stringify(data)).not.toContain('PRIVATE')
  expect(filter(data, 'private')).toEqual([])
})

it.each([
  ['chrome://settings/PRIVATE', 'Browser page'], ['edge://newtab/#PRIVATE', 'New tab'],
  ['about:PRIVATE', 'Browser page'], ['chrome-extension://PRIVATE/abc', 'Extension page'],
  ['file:///PRIVATE', 'Local file'], ['data:text/plain,PRIVATE', 'URL unavailable'],
  ['blob:https://PRIVATE', 'URL unavailable'], ['javascript:PRIVATE', 'URL unavailable'],
  ['relative/PRIVATE', 'URL unavailable'], ['https://example.com/' + 'a'.repeat(8200), 'URL unavailable'],
])('omits unsupported and oversized payloads %#', (raw, host) => {
  expect(address(raw)).toEqual({ host })
})

it('bounds and isolates plain titles, removes control characters and falls back for missing fields', () => {
  const entries = ['\u202e開発\u0000 <b>title</b>', '🌍'.repeat(300), '', undefined, 'a'.repeat(4097), 'C:\\PRIVATE', 'user:PRIVATE@site']
  const list = snapshot([{ ...win, tabs: entries.map((title, i) => ({ ...tab, id: i + 2, url: undefined, title })) }])
  expect(list[0]?.tabs.map(t => t.name)).toEqual(['開発 <b>title</b>', '🌍'.repeat(256), ...Array(5).fill('URL unavailable')])
})

it('keeps private, malformed and unsupported windows and tabs out of the list', () => {
  const others = ['popup', 'devtools', 'panel', undefined].map(type => ({ ...win, type }))
  expect(snapshot([...others, { ...win, id: undefined }, { ...win, incognito: true },
    { ...win, tabs: [{ ...tab, id: undefined }, { ...tab, windowId: 3 }, { ...tab, incognito: true }] }])).toEqual([])
})

it('keeps the host window first, preserves labels, statuses and native order through search', () => {
  const labels = new Map<number, number>()
  const other = { ...win, id: 5, tabs: [{ ...tab, id: 7, windowId: 5, title: 'Docs', index: 4 },
    { ...tab, id: 8, windowId: 5, index: 0, pinned: true, audible: true, mutedInfo: { muted: true },
      discarded: true, pendingUrl: 'PRIVATE', url: 'https://localhost:8080/app' }] }
  const list = snapshot([other, { ...win, focused: false }], labels)
  expect(list.map(g => g.label)).toEqual(['Current Window', 'Window 2'])
  expect(list[0]).toMatchObject({ current: true, focused: false, tabs: [{ self: true, active: true }] })
  expect(list[1]?.tabs[0]).toMatchObject({ id: 8, pinned: true, audible: true, muted: true, discarded: true, loading: true })
  expect(filter(list, '  ')).toBe(list)
  expect(filter(list, ' example.COM/Pat ')).toHaveLength(2)
  expect(filter(list, ' DOC ')[0]?.tabs[0]?.id).toBe(7)
  expect(filter(list, '8080')[0]?.tabs[0]?.id).toBe(8)
  expect(filter(list, 'https://')[1]?.tabs.map(t => t.id)).toEqual([8, 7])
  expect(filter(list, 'PRIVATE')).toEqual([])
  expect(snapshot([win, other], labels)).toHaveLength(2)
  snapshot([win], labels)
  expect(labels.size).toBe(0)
})

it.each([10, 50, 200, 500, 1000])('searches all %i authorized tabs in order', size => {
  const list = snapshot([{ ...win, tabs: Array.from({ length: size }, (_, i) => ({ ...tab, id: i + 1, index: i })) }])
  expect(filter(list, '/PATH')[0]?.tabs).toHaveLength(size)
  expect(filter(list, 'no results')).toEqual([])
  expect(filter(list, '')[0]?.tabs.at(-1)?.id).toBe(size)
})
