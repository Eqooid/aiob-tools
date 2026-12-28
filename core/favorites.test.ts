import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { dashboardTools } from './dashboard'
import { favoriteIds, orderPopupTools, toggleFavorite, watchFavorites } from './favorites'
import { searchCatalog, searchDashboard } from './search'

const storage = vi.hoisted(() => ({ getItem: vi.fn(), setItem: vi.fn(), watch: vi.fn() }))
vi.mock('wxt/utils/storage', () => ({ storage }))

const json = 'json-formatter'
const jwt = 'jwt-decoder'
const uuid = 'uuid-generator'
const key = 'local:favoriteToolIds'
const ids = dashboardTools.map(tool => tool.id)

it('can pin Image Extractor to the popup catalog', () => {
  const ids = favoriteIds(['image-extractor'])
  expect(orderPopupTools(searchCatalog(''), ids, '')[0]?.id).toBe('image-extractor')
})

it('favorites the Link Extractor shortcut in popup and catalog order', () => {
  const favorite = favoriteIds(['link-extractor'])
  expect(orderPopupTools(searchCatalog(''), favorite, '')[0]?.id).toBe('link-extractor')
  expect(favoriteIds([...favorite, json])).toEqual([json, 'link-extractor'])
})

it('prioritizes Regex Tester in popup favorites', () => {
  const favorites = favoriteIds(['regex-tester'])
  expect(orderPopupTools(dashboardTools, favorites, '')[0]?.id).toBe('regex-tester')
})

it('prioritizes Timestamp Converter in popup favorites', () => {
  const favorite = favoriteIds(['timestamp-converter'])
  expect(orderPopupTools(dashboardTools, favorite, '')[0]?.id).toBe('timestamp-converter')
})

it('prioritizes the URL editor in popup favorites', () => {
  const favorites = favoriteIds(['url-parser'])
  expect(favorites).toEqual(['url-parser'])
  expect(orderPopupTools(dashboardTools, favorites, '')[0]?.id).toBe('url-parser')
})

it('favorites Tab Manager through ordinary dashboard metadata', () => {
  const favorite = favoriteIds(['tab-manager'])
  expect(favorite).toEqual(['tab-manager'])
  expect(orderPopupTools(dashboardTools, favorite, '')[0]?.id).toBe('tab-manager')
})

it('can prioritize Text Diff in the popup without changing typed searches', () => {
  const favorite = favoriteIds(['text-diff', 'page-inspector'])
  expect(favorite).toEqual(['text-diff'])
  expect(orderPopupTools(dashboardTools, favorite, '')[0]?.id).toBe('text-diff')
  expect(orderPopupTools(searchDashboard('text'), favorite, 'text')).toEqual(searchDashboard('text'))
})

it.each([undefined, null, 123, 'jwt-decoder', { id: jwt }, false])('ignores malformed or missing %j', value => {
  expect(favoriteIds(value)).toEqual([])
})

it('retains only distinct eligible IDs in registry order without mutating the input', () => {
  const raw = Object.freeze([uuid, 'missing', jwt, 5, uuid, null, { id: json }, 'JWT-DECODER'])
  expect(favoriteIds(raw)).toEqual([jwt, uuid])
})

it('preserves registry order with zero or all favorites', () => {
  expect(orderPopupTools(dashboardTools, [], '')).toEqual(dashboardTools)
  expect(orderPopupTools(dashboardTools, [...ids].reverse(), '')).toEqual(dashboardTools)
})

it('partitions a blank query stably without duplicates and restores order after removal', () => {
  const favorites = [uuid, jwt, jwt]
  const remaining = ids.filter(id => !favorites.includes(id))
  expect(orderPopupTools(dashboardTools, favorites, '  ').map(t => t.id)).toEqual([jwt, uuid, ...remaining])
  expect(orderPopupTools(dashboardTools, [jwt], '').map(t => t.id)).toEqual([jwt, ...ids.filter(id => id !== jwt)])
  expect(dashboardTools.map(t => t.id)).toEqual(ids)
})

it('keeps overlapping keyword matches in search order', () => {
  const matches = searchDashboard('json')
  expect(matches.map(t => t.id)).toContain(jwt)
  expect(orderPopupTools(matches, [jwt], ' json ')).toEqual(matches)
})

let saved: unknown
let notify: (value: unknown) => void
const unsubscribe = vi.fn()
const changed = vi.fn()
const failed = vi.fn()

beforeEach(() => {
  vi.resetAllMocks()
  saved = [jwt]
  storage.getItem.mockImplementation(async () => saved)
  storage.watch.mockImplementation((_, listener) => {
    notify = listener
    return unsubscribe
  })
  storage.setItem.mockImplementation(async (_, value) => {
    saved = value
    notify?.(value)
  })
  let tail = Promise.resolve()
  vi.stubGlobal('navigator', {
    locks: {
      request: vi.fn((_: string, task: () => Promise<void>) => {
        const result = tail.then(task)
        tail = result.catch(() => {})
        return result
      }),
    },
  })
})

afterEach(() => vi.unstubAllGlobals())

it('loads once, watches changes and removals, and never writes on initialization or notification', async () => {
  const stop = watchFavorites(changed, failed)
  expect(changed).not.toHaveBeenCalled()
  await Promise.resolve()
  expect(storage.getItem).toHaveBeenCalledExactlyOnceWith(key)
  expect(storage.watch).toHaveBeenCalledExactlyOnceWith(key, expect.any(Function))
  expect(changed).toHaveBeenCalledWith([jwt])
  notify([uuid, uuid, 'missing'])
  expect(changed).toHaveBeenLastCalledWith([uuid])
  notify(null)
  expect(changed).toHaveBeenLastCalledWith([])
  stop()
  expect(unsubscribe).toHaveBeenCalledOnce()
  expect(storage.setItem).not.toHaveBeenCalled()
})

it('ignores a stale initial read after a newer storage change', async () => {
  const stop = watchFavorites(changed, failed)
  notify([json])
  await Promise.resolve()
  expect(changed).toHaveBeenCalledExactlyOnceWith([json])
  stop()
})

it('ignores initialization that resolves after cleanup', async () => {
  watchFavorites(changed, failed)()
  await Promise.resolve()
  expect(changed).not.toHaveBeenCalled()
})

it('reports a failed load and recovers from an external update without writing', async () => {
  storage.getItem.mockRejectedValueOnce(new Error('unavailable'))
  const stop = watchFavorites(changed, failed)
  await Promise.resolve()
  expect(failed).toHaveBeenCalledOnce()
  expect(changed).not.toHaveBeenCalled()
  notify([uuid])
  expect(changed).toHaveBeenCalledExactlyOnceWith([uuid])
  expect(storage.setItem).not.toHaveBeenCalled()
  stop()
})

it('rejects a failed read during a toggle without overwriting persisted IDs', async () => {
  storage.getItem.mockRejectedValueOnce(new Error('unavailable'))
  await expect(toggleFavorite(json)).rejects.toThrow('unavailable')
  expect(storage.setItem).not.toHaveBeenCalled()
})

it('ignores unsupported IDs without touching storage', async () => {
  await toggleFavorite('missing')
  expect(storage.getItem).not.toHaveBeenCalled()
  expect(storage.setItem).not.toHaveBeenCalled()
})

it('serializes rapid updates and preserves unrelated IDs', async () => {
  const stop = watchFavorites(changed, failed)
  const results = await Promise.all([toggleFavorite(json), toggleFavorite(uuid), toggleFavorite(json)])
  expect(results).toEqual(['added', 'added', 'removed'])
  expect(storage.setItem.mock.calls).toEqual([
    [key, [json, jwt]], [key, [json, jwt, uuid]], [key, [jwt, uuid]],
  ])
  expect(navigator.locks.request).toHaveBeenCalledWith(key, expect.any(Function))
  expect(changed).toHaveBeenLastCalledWith([jwt, uuid])
  stop()
})

it('retains confirmed favorites after a failed write and accepts the next toggle', async () => {
  const stop = watchFavorites(changed, failed)
  storage.setItem.mockRejectedValueOnce(new Error('denied'))
  await expect(toggleFavorite(jwt)).rejects.toThrow('denied')
  expect(changed).toHaveBeenCalledExactlyOnceWith([jwt])
  await toggleFavorite(uuid)
  expect(saved).toEqual([jwt, uuid])
  stop()
})
