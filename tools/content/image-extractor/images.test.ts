import { afterEach, expect, it, vi } from 'vitest'
import { extractImages, limits } from './extract-images'
import { defaults, destination, dimensions, filterImages, identify, minimum, parseResults, scoped, select } from './images'

const page = 'https://page.test/article'
const base = 'https://例え.test:8123/photos/'
class Picture {}
class Img {
  currentSrc = ''
  complete = true
  naturalWidth = 1920
  naturalHeight = 1080
  parentElement: object | null = null
  constructor(private attributes: Record<string, string> = {}) {}
  getAttribute(name: string) { return this.attributes[name] ?? null }
  getBoundingClientRect = vi.fn(() => ({ width: 24.75, height: 0 }))
}

function fixture(nodes: object[], override: Partial<typeof limits> = {}) {
  class Root { get baseURI() { return base } }
  class Doc extends Root {
    get URL() { return page }
    get designMode() { return 'off' }
    createTreeWalker() {
      const iter = nodes.values()
      return { nextNode: () => iter.next().value ?? null }
    }
  }
  vi.stubGlobal('Node', Root)
  vi.stubGlobal('Document', Doc)
  vi.stubGlobal('HTMLImageElement', Img)
  vi.stubGlobal('HTMLPictureElement', Picture)
  vi.stubGlobal('document', new Doc())
  return extractImages(page, { ...limits, ...override })!
}
afterEach(() => vi.unstubAllGlobals())

it('captures supported occurrences in order without fetching or selecting candidates', () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  const responsive = Object.assign(new Img({ src: 'other.jpg', srcset: 'x,y 1x, z 2x', loading: 'lazy' }),
    { currentSrc: 'https://img.test/a.webp', parentElement: new Picture(), complete: false })
  const linked = Object.assign(new Img({ src: '/linked.png', alt: '' }), { parentElement: { href: 'ignored' } })
  const result = fixture([{}, new Img(), new Img({ src: ' ' }), responsive, linked,
    Object.assign(new Img({ src: 'fallback.jpg' }), { currentSrc: 'data:image/png,abc' }),
    { src: 'video', poster: 'ignored' }])
  expect(result.skipped).toBe(3)
  expect(parseResults(result)?.images).toMatchObject([
    { position: 3, originalSrc: 'other.jpg', url: responsive.currentSrc, sourceType: 'currentSrc',
      insidePicture: true, srcset: 'x,y 1x, z 2x', loading: 'lazy', status: 'Pending', alt: null, title: null },
    { position: 4, sourceType: 'src', insidePicture: false, alt: '', renderedWidth: 24.75, renderedHeight: 0, status: 'Loaded' },
  ])
  expect(responsive.getBoundingClientRect).toHaveBeenCalledTimes(1)
  expect(fetch).not.toHaveBeenCalled()
  expect(extractImages(page + '#changed', limits)).toBeNull()
})

it('keeps signed URLs, fragments, order and base resolution intact', () => {
  const paths = ['http://test.test/x', 'a%20b.jpg?sig=X%2fy&b=3&a=4#p', '/root', '../up', '//test.test/x']
  const snapshot = fixture(paths.map(src => new Img({ src })))
  expect(snapshot.images.map(i => i.url)).toEqual(paths.map(src => new URL(src, base).href))
  expect(snapshot.images[1]?.url).toBe('https://xn--r8jz45g.test:8123/photos/a%20b.jpg?sig=X%2fy&b=3&a=4#p')
})

it('rejects unsafe protocols, malformed destinations and credentials on either side', () => {
  const bad = ['JaVaScRiPt:x', 'blob:https://site.test/a', 'data:image/png,a', 'file:///a', 'vbscript:x',
    'chrome://settings', 'edge://a', 'chrome-extension://a', 'custom:x', 'about:blank', 'https://[',
    'https://user@site.test/', 'https://:pass@site.test/']
  expect(fixture(bad.map(src => new Img({ src })))).toEqual({ images: [], skipped: bad.length, partial: false })
  for (const url of bad) expect(destination(url)).toBeUndefined()
  expect(destination('https://site.test/' + 'a'.repeat(limits.url))).toBeUndefined()
})

it('distinguishes unavailable from pending, missing dimensions and zero rendered size', () => {
  const broken = Object.assign(new Img({ src: 'broken' }), { naturalWidth: 0, naturalHeight: 0 })
  expect(parseResults(fixture([broken]))?.images[0]).toMatchObject({
    status: 'Unavailable', naturalWidth: null, naturalHeight: null, orientation: 'Unknown', ratio: null, renderedHeight: 0,
  })
  expect(dimensions(1920, 1080)).toEqual({ ratio: '16:9', orientation: 'Landscape' })
  expect(dimensions(1080, 1920)).toEqual({ ratio: '9:16', orientation: 'Portrait' })
  expect(dimensions(42, 42)).toEqual({ ratio: '1:1', orientation: 'Square' })
  expect(dimensions(null, 0).ratio).toBeNull()
})

it('decodes the final segment and estimates format only from its extension', () => {
  for (const ext of ['JPEG', 'png', 'WebP', 'AVIF', 'GIF', 'SVG', 'bmp', 'ico']) {
    expect(identify(new URL(base + 'a.' + ext + '?q=.jpg#x')).format).toBe(ext.toUpperCase())
  }
  expect(identify(new URL(base + 'a%20b.JPG'))).toMatchObject({ filename: 'a b.JPG', format: 'JPEG' })
  expect(identify(new URL(base + '%ZZ?format=.png'))).toMatchObject({ filename: '%ZZ', format: 'Unknown' })
  expect(identify(new URL(base)).filename).toBeNull()
})

it('clips metadata without splitting surrogate pairs or shortening URLs', () => {
  const long = 'x'.repeat(499) + '🚲'
  const img = new Img({ src: 'a', alt: long, title: long, srcset: 'x'.repeat(3000) })
  const result = fixture([img, new Img({ src: 'x'.repeat(limits.url + 1) })])
  expect(result).toMatchObject({ skipped: 1, partial: true, images: [{ truncated: true, alt: 'x'.repeat(499),
    title: 'x'.repeat(499), srcset: 'x'.repeat(limits.srcset) }] })
})

it('stops before extra layout reads at traversal, occurrence and inspection limits', () => {
  const next = new Img({ src: 'b' })
  for (const cap of [{ nodes: 1 }, { inspected: 1 }, { occurrences: 1 }]) {
    const result = fixture([new Img({ src: 'a' }), next], cap)
    expect(result.partial).toBe(true)
    expect(result.images).toHaveLength(1)
  }
  expect(next.getBoundingClientRect).not.toHaveBeenCalled()
})

it('bounds serialized UTF-8 data and rejects oversized or malformed frame results', () => {
  const snapshot = fixture(Array.from({ length: 500 }, () => new Img({ src: 'a', srcset: '漢'.repeat(2048) })))
  expect(snapshot.partial).toBe(true)
  expect(new TextEncoder().encode(JSON.stringify(snapshot)).length).toBeLessThan(limits.bytes)
  expect(parseResults(snapshot)?.images.length).toBeGreaterThan(0)
  const first = snapshot.images[0]!
  snapshot.images.push({ ...first, position: snapshot.images.length + 1 })
  expect(parseResults(snapshot)).toBeUndefined()
  for (const patch of [{ position: 2 }, { url: 'file:///secret' }, { naturalWidth: 0 }, { renderedWidth: -1 },
    { alt: 'a'.repeat(501) }, { srcset: 'a'.repeat(2049) }, { extra: true }]) {
    expect(parseResults({ ...snapshot, images: [{ ...first, ...patch }] })).toBeUndefined()
  }
})

it('suppresses exact duplicates after matching across occurrences and leaves the snapshot intact', () => {
  const paths = ['a.jpg', new URL('a.jpg', base).href, 'a.jpg?a&b', 'a.jpg?b&a', 'a.jpg#x', 'a.jpg#y']
  const result = parseResults(fixture(paths.map((src, i) => new Img({ src, alt: i === 1 ? 'ÉTÉ' : '' }))))!
  expect(result.unique).toBe(5)
  expect(filterImages(result.images, { ...defaults, hide: true }).map(i => i.position)).toEqual([1, 3, 4, 5, 6])
  expect(filterImages(result.images, { ...defaults, hide: true, query: 'été' })).toEqual([result.images[1]])
  expect(filterImages(result.images, defaults)).toEqual(result.images)
  expect(result.images).toHaveLength(6)
})

it('combines metadata constraints and excludes empty alt and unknown dimensions when appropriate', () => {
  const images = parseResults(fixture([new Img({ src: 'https://host.test/F%20X.jpg?sig=123', title: 'Cover' }),
    Object.assign(new Img({ src: 'b', alt: '' }), { naturalWidth: 0, naturalHeight: 0 })]))!.images
  const filters = { ...defaults, width: '1000', height: '700', format: 'JPEG', orientation: 'Landscape', host: 'host.test' }
  for (const query of ['f x', 'HOST', 'Sig=123', 'cover']) expect(filterImages(images, { ...filters, query })).toEqual([images[0]])
  expect(filterImages(images, { ...defaults, missing: true })).toEqual([images[0]])
  expect(filterImages(images, { ...defaults, orientation: 'Unknown' })).toEqual([images[1]])
  expect(filterImages(images, { ...defaults, width: '1' })).toEqual([images[0]])
  expect(filterImages(images, { ...filters, height: '1200' })).toEqual([])
  for (const value of ['-1', '0.1', '3e4', 'x', '99999999999999999']) expect(minimum(value)).toBeNaN()
  expect(minimum('')).toBe(0)
})

it('scopes selection by position across batches and drops hidden occurrences', () => {
  const images = parseResults(fixture(Array.from({ length: limits.batch + 1 }, () => new Img({ src: 'a' }))))!.images
  const ids = select(images)
  expect(ids.size).toBe(61)
  const visible = images.slice(1)
  expect(select(visible, ids).has(1)).toBe(false)
  expect(scoped(images, visible, ids, 'All')).toBe(images)
  expect(scoped(images, visible, ids, 'Filtered')).toBe(visible)
  expect(scoped(images, visible, new Set([61, 1, 2]), 'Selected')).toEqual([images[1], images[60]])
})
