export const limits = {
  inspected: 10_000, occurrences: 5_000, url: 8192, metadata: 500, bytes: 2 * 1024 * 1024,
  nodes: 100_000, labelNodes: 128, batch: 100,
}

export type Entry = {
  position: number
  text: string
  originalHref: string
  url: string
  target: string | null
  rel: string | null
  download: string | null
  truncated: boolean
}
export type Snapshot = { links: Entry[]; skipped: number; partial: boolean }

// Chromium serializes this function by itself. Only pass primitives and plain data.
export function extractLinks(expected: string, max: typeof limits): Snapshot | null {
  const read = (prototype: object, key: string, node: Node) =>
    Object.getOwnPropertyDescriptor(prototype, key)!.get!.call(node)
  if (expected.length > max.url || read(Document.prototype, 'URL', document) !== expected) return null
  const base: string = read(Node.prototype, 'baseURI', document)
  const result: Snapshot = { links: [], skipped: 0, partial: false }
  if (base.length > max.url || read(Document.prototype, 'designMode', document) === 'on') {
    return { ...result, partial: true }
  }
  const encoder = new TextEncoder()
  let bytes = 128 // Envelope, flags, counters and array delimiters.
  let inspected = 0
  let visited = 0
  const excluded = new Set(['script', 'style', 'template', 'noscript', 'iframe', 'textarea', 'select', 'input', 'option'])
  const attr = (element: Element, name: string): string | null => Element.prototype.getAttribute.call(element, name)
  const nameOf = (element: Element): string => read(Element.prototype, 'localName', element)

  // Manual descent lets us skip private subtrees and stop even on deep, link-free documents.
  function* walk(root: Node) {
    const tree = Document.prototype.createTreeWalker.call(document, root, 5) // Elements and text
    let node: Node | null = tree.firstChild()
    while (node) {
      if (++visited > max.nodes) {
        result.partial = true
        return
      }
      let descend = false
      if (node instanceof Element) {
        const editable = attr(node, 'contenteditable')
        descend = !excluded.has(nameOf(node)) && (editable === null ||
          (editable.length <= 16 && editable.trim().toLowerCase() === 'false'))
        if (descend) yield node
      } else if (node instanceof Text) yield node
      if (descend && tree.firstChild()) {
        node = tree.currentNode
        continue
      }
      while (!(node = tree.nextSibling())) {
        if (!tree.parentNode() || tree.currentNode === root) return
      }
    }
  }

  function record(element: Element, originalHref: string, url: string): Entry {
    let truncated = false
    function clip(value: string) {
      if (value.length <= max.metadata) return value
      truncated = true
      return value.slice(0, max.metadata).replace(/[\uD800-\uDBFF]$/, '')
    }
    function field(name: string) {
      const value = attr(element, name)
      return value === null ? null : clip(value)
    }
    function normalize(value: string) {
      return value.replace(/\s+/g, ' ').trim()
    }
    let label = ''
    let alt = ''
    let count = 0
    for (const child of walk(element)) {
      if (++count > max.labelNodes) {
        truncated = true
        break
      }
      if (child instanceof Text) {
        const remaining = max.metadata - label.length
        label += child.substringData(0, remaining)
        if (child.length > remaining) {
          truncated = true
          label = label.replace(/[\uD800-\uDBFF]$/, '')
          break
        }
      } else if (nameOf(child) === 'br') label = clip(label + ' ')
      else if (!alt && nameOf(child) === 'img') alt = normalize(clip(attr(child, 'alt') ?? ''))
    }
    const text = normalize(label) || normalize(field('aria-label') ?? '') || alt ||
      (nameOf(element) === 'area' && normalize(field('alt') ?? '')) || normalize(field('title') ?? '')
    return {
      position: inspected, text, originalHref, url, target: field('target'), rel: field('rel'),
      download: field('download'), truncated: truncated || visited > max.nodes,
    }
  }

  for (const node of walk(document)) {
    if (!(node instanceof Element) || !['a', 'area'].includes(nameOf(node)) ||
        read(Element.prototype, 'namespaceURI', node) !== 'http://www.w3.org/1999/xhtml') continue
    const raw = attr(node, 'href')
    if (raw === null) continue
    if (++inspected > max.inspected || result.links.length >= max.occurrences) {
      result.partial = true
      break
    }
    const url = raw.length <= max.url ? URL.parse(raw, base) : null
    if (!url || url.href.length > max.url || !['http:', 'https:', 'mailto:', 'tel:'].includes(url.protocol) ||
        url.username || url.password) {
      result.skipped++
      if (raw.length > max.url || (url && url.href.length > max.url)) result.partial = true
      continue
    }
    const link = record(node, raw, url.href)
    bytes += encoder.encode(JSON.stringify(link)).length + 1
    if (bytes > max.bytes) {
      result.partial = true
      break
    }
    result.links.push(link)
  }
  return result
}
