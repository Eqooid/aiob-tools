import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, it, vi } from 'vitest'
import { ImageResults } from './ImageResults'
import { ImageRow } from './ImageRow'
import { limits } from './extract-images'
import { defaults, filterImages, parseResults, select } from './images'
import type { Session } from './session'

vi.mock('@/components/ui/button', () => ({ Button: 'button' }))
const entry = {
  url: 'https://example.test/a.jpg?private', originalSrc: 'a.jpg', sourceType: 'src', naturalWidth: null,
  naturalHeight: null, renderedWidth: 0, renderedHeight: 0, alt: '<img src="https://example.test">',
  title: null, loading: null, srcset: null, insidePicture: false, complete: true, truncated: false,
}
const results = parseResults({
  images: Array.from({ length: 90 }, (_, i) => ({ ...entry, position: i + 1 })), skipped: 0, partial: true,
})!
const session: Session = { act: vi.fn(), clear: vi.fn(), resetAction: vi.fn(), extract: vi.fn() }
afterEach(() => vi.unstubAllGlobals())

it('renders a bounded first batch with feedback and no image loading or automatic actions', () => {
  const markup = renderToStaticMarkup(createElement(ImageResults, { results, session }))
  expect(markup.match(/<li\b/g)).toHaveLength(limits.batch)
  expect(markup).toContain('Load more')
  expect(markup).toContain('Showing partial results')
  expect(markup).not.toMatch(/<img|<link|srcset=|url\(|\?private/i)
  expect(session.act).not.toHaveBeenCalled()
  expect(session.extract).not.toHaveBeenCalled()
})

it('keeps filtered list, grid and later rows inert even with unavailable images', () => {
  const fetch = vi.fn()
  const imageConstructor = vi.fn()
  vi.stubGlobal('fetch', fetch)
  vi.stubGlobal('Image', imageConstructor)
  const images = filterImages(results.images, { ...defaults, query: 'a.jpg', format: 'JPEG' })
  const ids = select(images)
  for (const grid of [true, false]) {
    const image = images[80]!
    const markup = renderToStaticMarkup(createElement(ImageRow, {
      image, grid, checked: ids.has(image.position), toggle: vi.fn(), act: session.act,
    }))
    expect(markup).toContain('checked')
    expect(markup).toContain('Open image 81 in new tab')
    expect(markup).not.toMatch(/<img|<link|srcset=|url\(|\?private/i)
  }
  expect(fetch).not.toHaveBeenCalled()
  expect(imageConstructor).not.toHaveBeenCalled()
})
