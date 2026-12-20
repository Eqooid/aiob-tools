import type { DocumentSnapshot, fields, Heading, ImageDeclaration, Structure } from './types'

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

  const page = new URL(expectedUrl)
  const structure: Structure = {
    headings: {
      total: 0, counts: { h1: 0, h2: 0, h3: 0, h4: 0, h5: 0, h6: 0 },
      outline: [], observations: { empty: 0, skippedLevels: 0 },
    },
    links: { total: 0, internal: 0, external: 0, fragment: 0, email: 0, telephone: 0,
      other: 0, uniqueDestinations: 0, newTab: 0, nofollow: 0 },
    images: { total: 0, withAlt: 0, missingAlt: 0, emptyAlt: 0, lazy: 0, withDimensions: 0, withoutDimensions: 0 },
    forms: { total: 0, get: 0, post: 0, other: 0, inputs: 0, textareas: 0, selects: 0, passwordInputs: 0, fileInputs: 0 },
    iframes: { total: 0, sameOrigin: 0, crossOrigin: 0, other: 0, sandboxed: 0, missingTitle: 0 },
    limits: { traversalIncomplete: false, outlineTruncated: false, headingTextTruncated: false,
      emptyCountIncomplete: false, uniqueDestinationsIncomplete: false },
  }
  const { headings, links, images, forms, iframes, limits } = structure
  const destinations = new Set<string>()
  let destinationSpace = 1024 * 1024
  let attributeSpace = 8 * 1024 * 1024
  const limit = Symbol()
  function attribute(element: Element, key: string) {
    // Named form controls can shadow properties on their form.
    const raw = Element.prototype.getAttribute.call(element, key)
    if (raw === null) return null
    attributeSpace -= raw.length
    if (raw.length > 8192 || attributeSpace < 0) throw limit
    // HTML keywords match the entire declaration, including any surrounding whitespace.
    return raw
  }

  function urlAttribute(element: Element, key: 'href' | 'src') {
    // Strip leading ASCII whitespace for empty and fragment checks. URL handles trailing spaces.
    return attribute(element, key)?.replace(/^[\t\n\f\r ]+/, '') ?? null
  }

  function destination(raw: string | null) {
    if (!raw) return
    if (base.length > 8192) throw limit
    try {
      const url = new URL(raw, base)
      if (url.href.length <= 8192 && ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) {
        return url
      }
    } catch {
      // Unusable declarations belong to the other category.
    }
  }

  function link(element: Element) {
    const href = urlAttribute(element, 'href')
    if (href === null) return
    const target = attribute(element, 'target')
    const rel = attribute(element, 'rel')
    const fragment = href.startsWith('#')
    const url = fragment ? undefined : destination(href)
    links.total++
    if (target && /^_blank$/i.test(target)) links.newTab++
    if (rel && /(?:^|[\t\n\f\r ])nofollow(?:$|[\t\n\f\r ])/i.test(rel)) links.nofollow++
    if (fragment) links.fragment++
    else if (/^mailto:/i.test(href)) links.email++
    else if (/^tel:/i.test(href)) links.telephone++
    else if (!url) links.other++
    else {
      if (url.origin === page.origin) links.internal++
      else links.external++
      url.hash = ''
      if (limits.uniqueDestinationsIncomplete || destinations.has(url.href)) return
      if (destinations.size >= 5000 || url.href.length > destinationSpace) {
        limits.uniqueDestinationsIncomplete = true
        return
      }
      destinationSpace -= url.href.length
      destinations.add(url.href)
      links.uniqueDestinations++
    }
  }

  function countImage(element: Element) {
    const alt = attribute(element, 'alt')?.trim() ?? null
    const lazy = attribute(element, 'loading')?.toLowerCase() === 'lazy'
    const positive = /^0*[1-9]\d*$/
    const sized = positive.test(attribute(element, 'width')?.trim() ?? '') &&
      positive.test(attribute(element, 'height')?.trim() ?? '')
    images.total++
    if (alt === null) images.missingAlt++
    else if (alt) images.withAlt++
    else images.emptyAlt++
    if (lazy) images.lazy++
    if (sized) images.withDimensions++
    else images.withoutDimensions++
  }

  function frame(element: Element) {
    const url = element.hasAttribute('srcdoc') ? undefined : destination(urlAttribute(element, 'src'))
    const titled = !!attribute(element, 'title')?.trim()
    iframes.total++
    if (!url) iframes.other++
    else if (url.origin === page.origin) iframes.sameOrigin++
    else iframes.crossOrigin++
    if (element.hasAttribute('sandbox')) iframes.sandboxed++
    if (!titled) iframes.missingTitle++
  }

  let previousLevel = 0
  let textSpace = 1024 * 1024
  const active: { element: Element; entry: Heading }[] = []
  function startHeading(element: Element, tag: keyof typeof headings.counts) {
    const level = Number(tag[1])
    if (previousLevel && level > previousLevel + 1) headings.observations.skippedLevels++
    previousLevel = level
    headings.total++
    headings.counts[tag]++
    const entry = { level, text: '', truncated: false }
    if (headings.total <= 200) headings.outline.push(entry)
    else limits.outlineTruncated = true
    active.push({ element, entry })
  }

  function appendText(node: Text) {
    const entry = active.at(-1)?.entry
    if (!entry || entry.truncated) return
    const size = Math.min(node.length, textSpace, 4096)
    textSpace -= size
    const value = (entry.text + node.substringData(0, size)).replace(/\s+/g, ' ').trimStart()
    entry.text = value
    if (size < node.length || value.length > 256) {
      entry.text = value.slice(0, 256).replace(/[\uD800-\uDBFF]$/, '')
      entry.truncated = limits.headingTextTruncated = true
    }
  }

  let control: Element | undefined
  const excluded = new Set(['script', 'style', 'template', 'iframe', 'textarea', 'select', 'option', 'input', 'datalist'])
  function visit(element: Element) {
    const tag = element instanceof HTMLFormElement ? 'form' : element.localName
    if (!control && (tag === 'button' || tag === 'output')) control = element
    // Conservatively exclude even malformed, padded editable declarations.
    const editable = attribute(element, 'contenteditable')?.trim().toLowerCase()
    if (editable === '' || editable === 'true' || editable === 'plaintext-only') return false
    if (!(element instanceof HTMLFormElement) && element.namespaceURI !== 'http://www.w3.org/1999/xhtml') return !excluded.has(tag)
    if (/^h[1-6]$/.test(tag)) startHeading(element, tag as keyof typeof headings.counts)
    else if (tag === 'a') link(element)
    else if (tag === 'img') countImage(element)
    else if (tag === 'iframe') frame(element)
    else if (tag === 'form') {
      const method = attribute(element, 'method')?.toLowerCase()
      forms.total++
      if (method === 'post') forms.post++
      else if (method === 'dialog') forms.other++
      else forms.get++
    } else if (tag === 'input') {
      const type = attribute(element, 'type')?.toLowerCase()
      forms.inputs++
      if (type === 'password') forms.passwordInputs++
      if (type === 'file') forms.fileInputs++
    } else if (tag === 'textarea') forms.textareas++
    else if (tag === 'select') forms.selects++
    else if (tag === 'br' && !control) {
      const entry = active.at(-1)?.entry
      if (entry && !entry.truncated && entry.text && !entry.text.endsWith(' ') && entry.text.length < 256) entry.text += ' '
    }
    return !excluded.has(tag)
  }

  // Descend and unwind explicitly so each text node is considered at most once.
  function scan(body: HTMLElement) {
    const walker = document.createTreeWalker(body)
    let node = walker.firstChild()
    let elements = 0
    let nodes = 0
    while (node) {
      if (++nodes > 150000) throw limit
      if (node instanceof Element) {
        if (++elements > 50000) throw limit
        if (visit(node) && walker.firstChild()) {
          node = walker.currentNode
          continue
        }
      } else if (!control && node instanceof Text) appendText(node)
      while (walker.currentNode !== body) {
        if (walker.currentNode === control) control = undefined
        if (active.at(-1)?.element === walker.currentNode) {
          const { entry } = active.pop()!
          entry.text = entry.text.trimEnd()
          if (!entry.text) {
            if (entry.truncated) limits.emptyCountIncomplete = true
            else headings.observations.empty++
          }
        }
        node = walker.nextSibling()
        if (node) break
        walker.parentNode()
      }
    }
  }

  try {
    if (!document.body || document.body.isContentEditable || document.designMode === 'on') throw limit
    scan(document.body)
  } catch (error) {
    if (error !== limit) throw error
    limits.traversalIncomplete = limits.uniqueDestinationsIncomplete = limits.emptyCountIncomplete = true
    for (const { entry } of active) entry.truncated = limits.headingTextTruncated = true
  }

  const snapshot = { overview, metadata, social: { openGraph, twitter }, structure, truncated, omittedUrls }
  // Count escaped UTF-8 including formatting and the longest browser enrichment.
  const enriched = { ...snapshot, overview: { ...overview, hostname: page.hostname, protocol: 'HTTPS', status: 'Complete' } }
  let bytes = encoder.encode(JSON.stringify(enriched, null, 2)).length
  while (bytes > 256 * 1024 && headings.outline.length) {
    // Removing an entry also frees indentation and separators.
    bytes -= encoder.encode(JSON.stringify(headings.outline.pop())).length
    limits.outlineTruncated = true
  }
  return snapshot
}
