export const limits = {
  inspected: 5000, occurrences: 2000, nodes: 100_000, url: 8192, metadata: 500,
  srcset: 2048, bytes: 2 * 1024 * 1024, batch: 60,
  candidates: 32,
  // Shared sticky grammar for a conservative subset: a lone URL or a list with
  // explicit width/density descriptors. Literal commas in URL tokens are ambiguous.
  candidate: [
    /[ \t\n\r\f]*/.source,
    /((?![a-zA-Z][\w+.-]*:(?!\/\/))[^,\s\\\x00-\x1f]+)/.source,
    /(?:[ \t\n\r\f]+([1-9]\d{0,8}w|(?:0|[1-9]\d{0,5})(?:\.\d{1,6})?x))?/.source,
    /[ \t\n\r\f]*(,|$)/.source,
  ].join(''),
}

export type Entry = {
  position: number
  url: string
  originalSrc: string | null
  sourceType: 'currentSrc' | 'src'
  naturalWidth: number | null
  naturalHeight: number | null
  renderedWidth: number | null
  renderedHeight: number | null
  alt: string | null
  title: string | null
  loading: string | null
  srcset: string | null
  srcsetStatus: 'absent' | 'available' | 'omitted' | 'oversized'
  insidePicture: boolean
  complete: boolean
  truncated: boolean
}
export type Snapshot = { images: Entry[]; skipped: number; partial: boolean }

// Serialized into the isolated main frame. Document properties can be shadowed by named elements.
export function extractImages(expected: string, max: typeof limits): Snapshot | null {
  const read = (prototype: object, key: string) =>
    Object.getOwnPropertyDescriptor(prototype, key)!.get!.call(document)
  if (expected.length > max.url || read(Document.prototype, 'URL') !== expected) return null
  const base: string = read(Node.prototype, 'baseURI')
  const result: Snapshot = { images: [], skipped: 0, partial: false }
  if (base.length > max.url || read(Document.prototype, 'designMode') === 'on') return { ...result, partial: true }

  const tree = Document.prototype.createTreeWalker.call(document, document)
  const encoder = new TextEncoder()
  const candidate = new RegExp(max.candidate, 'y')
  function responsive(value: string | null): Entry['srcsetStatus'] {
    if (value === null) return 'absent'
    if (value.length > max.srcset) return 'oversized'
    if (value === '') return 'available'
    candidate.lastIndex = 0
    const descriptors = new Set<number>()
    let unit: string | undefined
    while (descriptors.size < max.candidates) {
      const match = candidate.exec(value)
      if (!match) return 'omitted'
      const [, raw, descriptor, comma] = match
      if (!raw || raw.length > max.url || /^\d+(?:\.\d+)?[wx]$/.test(raw)) return 'omitted'
      const url = URL.parse(raw, base)
      if (!url || url.href.length > max.url || !['http:', 'https:'].includes(url.protocol) ||
          url.username || url.password) return 'omitted'
      if (!descriptor) return comma || unit ? 'omitted' : 'available'
      unit ??= descriptor.at(-1)
      const number = Number(descriptor.slice(0, -1))
      if (!number || unit !== descriptor.at(-1) || descriptors.has(number)) return 'omitted'
      descriptors.add(number)
      if (!comma) return 'available'
    }
    return 'omitted'
  }
  let bytes = 128 // Reserve space for the envelope and counters.
  let position = 0
  let visited = 0
  for (let node = tree.nextNode(); node; node = tree.nextNode()) {
    if (++visited > max.nodes) {
      result.partial = true
      break
    }
    if (!(node instanceof HTMLImageElement)) continue
    if (position >= max.inspected || result.images.length >= max.occurrences) {
      result.partial = true
      break
    }
    position++
    const img = node
    const originalSrc = img.getAttribute('src')
    const current = img.currentSrc
    if ((current?.length ?? 0) > max.url || (originalSrc?.length ?? 0) > max.url) {
      result.skipped++
      result.partial = true
      continue
    }
    const selected = !!current?.trim()
    const raw = selected ? current : originalSrc
    const url = raw?.trim() ? URL.parse(raw, base) : null
    if (!url || url.href.length > max.url || !['http:', 'https:'].includes(url.protocol) ||
        url.username || url.password) {
      result.skipped++
      if (url && url.href.length > max.url) result.partial = true
      continue
    }
    // A responsive image may also have a credential-bearing fallback.
    const fallback = selected && originalSrc ? URL.parse(originalSrc, base) : null
    if (fallback?.username || fallback?.password) {
      result.skipped++
      continue
    }
    let truncated = false
    function field(name: string) {
      const value = img.getAttribute(name)
      if (value === null || value.length <= max.metadata) return value
      truncated = true
      return value.slice(0, max.metadata).replace(/[\uD800-\uDBFF]$/, '')
    }
    const srcset = img.getAttribute('srcset')
    const srcsetStatus = responsive(srcset)
    const rect = img.getBoundingClientRect()
    const measure = (n: number) => Number.isFinite(n) && n >= 0 ? n : null
    const entry: Entry = {
      position, url: url.href, originalSrc, sourceType: selected ? 'currentSrc' : 'src',
      naturalWidth: img.naturalWidth || null, naturalHeight: img.naturalHeight || null,
      renderedWidth: measure(rect.width), renderedHeight: measure(rect.height),
      alt: field('alt'), title: field('title'), loading: field('loading'),
      srcsetStatus, srcset: srcsetStatus === 'available' ? srcset : null,
      insidePicture: img.parentElement instanceof HTMLPictureElement, complete: img.complete, truncated,
    }
    bytes += encoder.encode(JSON.stringify(entry)).length + 1
    if (bytes > max.bytes) {
      result.partial = true
      break
    }
    result.images.push(entry)
  }
  return result
}
