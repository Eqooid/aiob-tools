import type { DocumentSnapshot, fields, ImageDeclaration } from './types'

// Chromium serializes just this function. Keep all runtime helpers inside it.
export function inspectDocument(expectedUrl: string, allowed: typeof fields): DocumentSnapshot | null {
  if (document.URL !== expectedUrl || expectedUrl.length > 8192) return null

  let truncated = false
  let omittedUrls = false
  // Reserve 4 KiB for the fixed keys, nesting and up to ten image records.
  let remaining = 124 * 1024
  const encoder = new TextEncoder()
  function budget(value: string) {
    const size = encoder.encode(JSON.stringify(value)).length
    if (size > remaining) {
      truncated = true
      return ''
    }
    remaining -= size
    return value
  }

  function text(raw = '') {
    let value = raw.trim()
    if (value.length > 4096) {
      truncated = true
      value = value.slice(0, 4096).replace(/[\uD800-\uDBFF]$/, '')
    }
    return budget(value)
  }

  const base = document.baseURI
  function resolve(raw: string) {
    if (raw.length > 8192) {
      truncated = true
      return ''
    }
    try {
      const url = new URL(raw, base)
      if (url.href.length > 8192) truncated = true
      else if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) {
        return budget(url.href)
      }
    } catch {
      // Omit invalid declarations without returning their raw values.
    }
    omittedUrls = true
    return ''
  }

  const overview = {
    url: budget(expectedUrl),
    title: text(document.title),
    language: text(document.documentElement?.lang),
    charset: text(document.characterSet),
    doctype: text(document.doctype?.name),
  }
  const metadata: DocumentSnapshot['metadata'] = {}
  const openGraph: DocumentSnapshot['social']['openGraph'] = { images: [] }
  const twitter: DocumentSnapshot['social']['twitter'] = {}
  let image: ImageDeclaration | undefined
  let visited = 0
  for (let node = document.head?.firstElementChild; node; node = node.nextElementSibling) {
    if (++visited > 1024) {
      truncated = true
      break
    }
    if (node.localName === 'link') {
      const rel = node.getAttribute('rel') ?? ''
      if (rel.length > 4096) {
        truncated = true
        continue
      }
      const tokens = rel.toLowerCase().split(/[\t\n\f\r ]+/)
      for (const key of ['canonical', 'icon'] as const) {
        if (metadata[key] || !tokens.includes(key)) continue
        const raw = node.getAttribute('href')?.trim()
        const url = raw && resolve(raw)
        if (url) metadata[key] = url
      }
      continue
    }
    if (node.localName !== 'meta') continue
    const name = node.getAttribute('name')?.trim().slice(0, 64).toLowerCase()
    const property = node.getAttribute('property')?.trim().slice(0, 64).toLowerCase()
    const standard = allowed.metadata.find(key => key === name)
    const og = property?.startsWith('og:') ? property : name
    const graph = allowed.openGraph.find(key => key === og)
    const card = allowed.twitter.find(key => key === (name?.startsWith('twitter:') ? name : property))
    const detail = (['alt', 'width', 'height'] as const).find(key => og === 'og:image:' + key)
    if (!standard && !graph && !card && !detail && og !== 'og:image') continue

    if (og === 'og:image') image = undefined
    const raw = node.getAttribute('content')?.trim()
    if (!raw) continue
    if (standard && !metadata[standard]) metadata[standard] = text(raw)
    if (graph && !openGraph[graph]) {
      const value = graph === 'og:url' ? resolve(raw) : text(raw)
      if (value) openGraph[graph] = value
    }
    if (card && !twitter[card]) {
      const value = card === 'twitter:image' ? resolve(raw) : text(raw)
      if (value) twitter[card] = value
    }
    if (og === 'og:image') {
      if (openGraph.images.length >= 10) {
        truncated = true
        continue
      }
      const url = resolve(raw)
      if (url) {
        image = { url }
        openGraph.images.push(image)
      }
    } else if (image && detail && !image[detail]) {
      if (detail === 'alt' || /^[1-9]\d{0,8}$/.test(raw)) image[detail] = text(raw)
    }
  }
  return { overview, metadata, social: { openGraph, twitter }, truncated, omittedUrls }
}
