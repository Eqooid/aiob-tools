import { afterEach, expect, it, vi } from 'vitest'
import { extractImages, limits } from './extract-images'
import { csv, plain } from './export-images'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Details, ImageRow } from './ImageRow'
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

function fixture(nodes: object[], override: Partial<typeof limits> = {}, baseURI = base) {
  class Root { get baseURI() { return baseURI } }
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

it('F01 keeps the selected image without retaining alternate credentials', () => {
  const user = 'review-user-23a'
  const password = 'review-password-23a'
  const currentSrc = 'https://cdn.test/ok.jpg'
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  const snapshot = fixture([Object.assign(new Img({
    src: 'ok.jpg', alt: 'Example', srcset: 'ok.jpg 1x, https://' + user + ':' + password + '@cdn.test/photo.jpg 2x',
  }), { currentSrc })])
  const { images } = parseResults(snapshot)!
  expect(images).toMatchObject([{ url: currentSrc, originalSrc: 'ok.jpg', alt: 'Example' }])
  const markup = [true, false].map(grid => renderToStaticMarkup(createElement(ImageRow, {
    image: images[0]!, grid, checked: false, toggle: vi.fn(), act: vi.fn(),
  })))
  const details = renderToStaticMarkup(createElement(Details, { image: images[0]! }))
  expect(details).toContain('Omitted for privacy')
  expect(images[0]).toMatchObject({ srcset: null, srcsetStatus: 'omitted', truncated: false })
  for (const value of [user, password]) {
    expect.soft(details.includes(value), 'expanded details').toBe(false)
    expect.soft(csv(images).includes(value), 'CSV').toBe(false)
    expect.soft(JSON.stringify(snapshot).includes(value), 'raw snapshot').toBe(false)
    expect.soft(JSON.stringify(images).includes(value), 'parsed images').toBe(false)
    expect(markup.join('')).not.toContain(value)
    expect(plain(images)).toBe(currentSrc)
  }
  expect(fetch).not.toHaveBeenCalled()
})

function responsive(srcset: string, baseURI = base) {
  return fixture([new Img({ src: 'https://cdn.test/main.jpg', srcset })], {}, baseURI)
}

it('omits the entire list for credentials in any position, including encoded userinfo', () => {
  const authorities = ['demo:fakepass', 'demo', ':fakepass', '%64emo', 'demo:%66akepass']
  for (const authority of authorities) {
    for (const prefix of ['HTTPS:', 'http:', '']) {
      const unsafe = prefix + '//' + authority + '@cdn.test/a'
      for (const list of ['  ' + unsafe + ' 1x, b 2x', 'a 1x,\n' + unsafe + ' 2x, c 3x', 'a 1x, ' + unsafe + ' 2x']) {
        const snapshot = responsive(list)
        expect(snapshot.images).toMatchObject([{ srcset: null, srcsetStatus: 'omitted', truncated: false }])
        expect(JSON.stringify(snapshot)).not.toContain(authority)
      }
    }
  }
})

it('retains supported candidate text exactly, including valid path and query punctuation', () => {
  for (const srcset of ['', 'small.jpg 1x, large.jpg 2x', '/images/a.webp 400w, /images/b.webp 800w',
    'https://cdn.test/a.jpg 1x,\nhttps://cdn.test/b.jpg 2x',
    ' \t../a%20b.jpg?sig=%2F@a&v=2#p   1.5x,\r\n//cdn.test/@artist/a.jpg\t2x ',
    'HTTP://cdn.test/a 1x,HTTPS://cdn.test/b 2x']) {
    const result = parseResults(responsive(srcset, 'http://other.test/sub/'))!
    expect(result.images[0]).toMatchObject({ srcset, srcsetStatus: 'available' })
    expect(csv(result.images)).toContain(srcset)
  }
  expect(fixture([new Img({ src: 'a' })]).images[0]).toMatchObject({ srcsetStatus: 'absent', srcset: null })
  for (const baseURI of ['file:///photos/', 'https://demo:fakepass@cdn.test/']) {
    expect(responsive('relative 1x', baseURI).images[0]?.srcsetStatus).toBe('omitted')
  }
})

it('fails closed for unsupported schemes, ambiguous commas and malformed syntax', () => {
  const unsupported = ['JaVaScRiPt:alert(1)', 'data:image/png;base64,YQ==', 'blob:https://cdn.test/a',
    'file:///a', 'vbscript:x', 'chrome://a', 'chrome-extension://a', 'edge://a', 'about:blank', 'custom://a']
  for (const srcset of [...unsupported.map(url => 'a 1x, ' + url + ' 2x'),
    'a 1q', 'a 0w', 'a 0x', 'a 1x, b 1x', 'a 1x, b 2w', 'a 1x 2x', ' 1x', 'a 1x, 2x',
    ',a 1x', 'a 1x,', 'a 1x,, b 2x', 'a,b.jpg 1x', 'a,https://demo:fakepass@cdn.test/a 2x',
    'a 1x, https://[ 2x', 'a 1x, https:demo:fakepass@cdn.test/b 2x']) {
    const result = parseResults(responsive(srcset))!
    expect(result.images).toMatchObject([{ srcset: null, srcsetStatus: 'omitted' }])
    expect(csv(result.images)).not.toContain(srcset)
  }
})

it('checks full attribute size before parsing and caps candidate count and resolved URL length', () => {
  const credentials = 'https://demo:fakepass@cdn.test/a 2x'
  for (const length of [limits.srcset - 1, limits.srcset]) {
    const srcset = 'a'.repeat(length)
    expect(parseResults(responsive(srcset))!.images[0]).toMatchObject({ srcset, srcsetStatus: 'available' })
  }
  for (const value of ['a'.repeat(limits.srcset + 1), 'a'.repeat(limits.srcset) + ' 1x, ' + credentials,
    'a'.repeat(limits.srcset - 20) + ' 1x, ' + credentials]) {
    const snapshot = responsive(value)
    expect(snapshot.images[0]).toMatchObject({ srcset: null, srcsetStatus: 'oversized', truncated: false })
    expect(JSON.stringify(snapshot)).not.toContain('demo')
  }
  const list = (n: number) => Array.from({ length: n }, (_, i) => 'a ' + (i + 1) + 'w').join(', ')
  expect(responsive(list(limits.candidates)).images[0]?.srcsetStatus).toBe('available')
  expect(responsive(list(limits.candidates + 1)).images[0]?.srcsetStatus).toBe('omitted')
  expect(responsive('漢'.repeat(1000)).images[0]?.srcsetStatus).toBe('omitted')
})

it('rejects forged responsive payloads and credential-bearing primary or original URLs', () => {
  const snapshot = responsive('a 1x, b 2x')
  const entry = snapshot.images[0]!
  const unsafe = '//demo:fakepass@cdn.test/a'
  const { srcsetStatus, ...missing } = entry
  expect(srcsetStatus).toBe('available')
  expect(parseResults({ ...snapshot, images: [missing] })).toBeUndefined()
  for (const patch of [{ srcsetStatus: 'other' }, { srcsetStatus: 'absent' }, { srcsetStatus: 'omitted' },
    { srcsetStatus: 'oversized' }, { srcset: null }, { srcset: 'a 1x, ' + unsafe + ' 2x' },
    { srcset: 'data:text/html,x' }, { srcset: 'a'.repeat(limits.srcset + 1) }, { raw: unsafe },
    { url: 'https:' + unsafe }, { originalSrc: unsafe }, { originalSrc: 'HTTPS:' + unsafe }]) {
    expect(parseResults({ ...snapshot, images: [{ ...entry, ...patch }] })).toBeUndefined()
  }
  const fallback = Object.assign(new Img({ src: unsafe }), { currentSrc: entry.url })
  expect(fixture([fallback]).skipped).toBe(1)
})

it('exports only retained responsive metadata across scopes without modifying the snapshot', () => {
  const unsafe = 'a 1x, //demo:fakepass@cdn.test/a 2x'
  const images = parseResults(fixture([new Img({ src: 'a', srcset: unsafe, alt: '漢' }),
    new Img({ src: 'b', srcset: 'b 1x, c 2x' })]))!.images
  const before = JSON.stringify(images)
  for (const scope of ['All', 'Filtered', 'Selected']) {
    const rows = scoped(images, images, new Set([1]), scope)
    expect(plain(rows)).toBe(rows.map(row => row.url).join('\n'))
    expect(csv(rows)).not.toMatch(/demo|fakepass/)
    expect(csv(rows)).toContain('"omitted"')
    expect(csv(rows)).toContain('漢')
    if (scope !== 'Selected') expect(csv(rows)).toContain('"b 1x, c 2x"')
  }
  expect(csv([{ ...images[1]!, srcset: unsafe }])).not.toContain('fakepass')
  expect(JSON.stringify(images)).toBe(before)
})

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
      insidePicture: true, srcset: null, srcsetStatus: 'omitted', loading: 'lazy', status: 'Pending', alt: null, title: null },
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
    title: 'x'.repeat(499), srcset: null, srcsetStatus: 'oversized' }] })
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
  const snapshot = fixture(Array.from({ length: 500 }, () => new Img({
    src: 'a', srcset: 'a'.repeat(2048), alt: '漢'.repeat(500), title: '漢'.repeat(500),
  })))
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
