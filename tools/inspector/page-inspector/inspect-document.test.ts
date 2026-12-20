import { afterEach, expect, it, vi } from 'vitest'
import { inspectDocument } from './inspect-document'
import { fields } from './types'

const url = 'https://example.test/path?q=1#top'
type Tag = Record<string, string>
const meta = (name: string, content: string) => ({ name, content })
const og = (key: string, content: string) => ({ property: 'og:' + key, content })

function fixture(tags: Tag[], overrides = {}) {
  const nodes = tags.map((tag, index): object => ({
    localName: tag.rel ? 'link' : 'meta',
    getAttribute: (key: string) => tag[key] ?? null,
    get nextElementSibling() { return nodes[index + 1] },
  }))
  vi.stubGlobal('document', {
    URL: url, title: 'Sample', documentElement: { lang: 'fr' }, characterSet: 'UTF-8',
    doctype: { name: 'html' }, baseURI: 'https://example.test/base/dir/',
    head: { firstElementChild: nodes[0] }, ...overrides,
  })
  return inspectDocument(url, fields)!
}

afterEach(() => { vi.unstubAllGlobals() })

it('reads only approved fields and skips missing, blank and later values', () => {
  const result = fixture([
    { name: 'description' }, meta('description', ' '), meta(' DeScrIPtion ', '  日本語 🌍  '),
    meta('description', 'later'), meta('csrf-token', 'secret'), meta('__proto__', 'secret'),
    meta('keywords', 'a, b'), meta('author', 'Demo'), meta('robots', 'index'),
    meta('googlebot', 'noindex'), meta('generator', 'Local'), meta('viewport', 'width=device-width'),
    meta('theme-color', '#333'), { rel: 'apple-touch-icon', href: 'wrong' },
    { rel: ' Shortcut\tICON ', href: '/icon.ico' }, { rel: 'Canonical', href: '../a' },
  ])
  expect(result.overview).toEqual({ url, title: 'Sample', language: 'fr', charset: 'UTF-8', doctype: 'html' })
  expect(result.metadata).toEqual({
    description: '日本語 🌍', keywords: 'a, b', author: 'Demo', robots: 'index', googlebot: 'noindex',
    generator: 'Local', viewport: 'width=device-width', 'theme-color': '#333',
    icon: 'https://example.test/icon.ico', canonical: 'https://example.test/base/a',
  })
  expect(JSON.stringify(result)).not.toContain('secret')
})

it('handles missing head, language and doctype without inferring declarations', () => {
  const result = fixture([], { head: null, documentElement: {}, doctype: null })
  expect(result.overview).toMatchObject({ language: '', doctype: '' })
  expect(result.metadata).toEqual({})
  expect(result.social).toEqual({ openGraph: { images: [] }, twitter: {} })
})

it('rejects a replacement document before reading the head', () => {
  expect(fixture([], { URL: url + 'changed' })).toBeNull()
})

it('groups image details in order and resets association even for rejected images', () => {
  const result = fixture([
    meta('OG:TITLE', 'First'), og('title', 'Second'), og('image:alt', 'orphan'),
    og('image', 'one'), og('image:width', '300'), og('image:height', 'bad'),
    og('image', 'javascript:x'), og('image:alt', 'wrong'), og('image:height', '55'),
    og('image', '//cdn.test/two'), og('image:height', '100'), og('image:alt', '二'),
  ])
  expect(result.social.openGraph).toEqual({
    'og:title': 'First',
    images: [{ url: 'https://example.test/base/dir/one', width: '300' },
      { url: 'https://cdn.test/two', height: '100', alt: '二' }],
  })
  expect(result.social.twitter).toEqual({})
})

it('accepts both Twitter attributes and keeps the first meaningful declaration', () => {
  expect(fixture([
    { property: ' Twitter:Title ', content: '🌕' }, meta('twitter:title', 'later'),
    meta('twitter:card', 'summary'), meta('twitter:image', '/a'), meta('twitter:image:alt', 'moon'),
    meta('twitter:creator', '@demo'), meta('twitter:site', '@site'), og('description', 'ignored'),
  ]).social.twitter).toEqual({
    'twitter:title': '🌕', 'twitter:card': 'summary', 'twitter:image': 'https://example.test/a',
    'twitter:image:alt': 'moon', 'twitter:creator': '@demo', 'twitter:site': '@site',
  })
})

it.each(['javascript:x', 'data:text/plain,secret', 'blob:https://a.test/u', 'file:///a',
  'http://[', 'https://user:pass@site.test/'])('omits unsupported URL %#', raw => {
  const result = fixture([og('url', raw), meta('twitter:image', raw), { rel: 'canonical', href: raw }])
  expect(result.omittedUrls).toBe(true)
  expect(JSON.stringify(result)).not.toContain(raw)
})

it('normalizes international domains and preserves queries and fragments', () => {
  expect(fixture([og('url', 'https://bücher.test/a?q=1#top')]).social.openGraph['og:url'])
    .toBe('https://xn--bcher-kva.test/a?q=1#top')
})

it('bounds text, image count and URL length without splitting emoji or exporting URL prefixes', () => {
  const long = 'x'.repeat(4095) + '🌏'
  const result = fixture([meta('description', long), og('url', long.repeat(3)),
    ...Array.from({ length: 12 }, () => og('image', '/a'))], { title: long })
  expect(result.truncated).toBe(true)
  expect(result.metadata.description).toBe('x'.repeat(4095))
  expect(result.overview.title).toBe(result.metadata.description)
  expect(result.social.openGraph.images).toHaveLength(10)
  expect(result.social.openGraph['og:url']).toBeUndefined()
})

it('bounds serialized UTF-8 including JSON escapes', () => {
  const result = fixture(Array.from({ length: 10 }, () =>
    [og('image', '/a'), og('image:alt', '\u0001'.repeat(4096))]).flat())
  expect(result.truncated).toBe(true)
  expect(new TextEncoder().encode(JSON.stringify(result)).length).toBeLessThanOrEqual(128 * 1024)
})

it('stops at the head child limit', () => {
  const result = fixture([...Array(1024).fill({}), meta('author', 'late')])
  expect(result.truncated).toBe(true)
  expect(result.metadata).toEqual({})
})
