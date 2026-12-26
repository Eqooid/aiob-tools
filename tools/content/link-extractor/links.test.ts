import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { extractLinks, limits } from './extract-links'
import { canOpen, defaults, filterLinks, parseResults, scoped, select, toggle } from './links'

const source = 'https://example.com/docs/page.html'
class Leaf {
  constructor(private data: string) {}
  get length() { return this.data.length }
  substringData(start: number, count: number) {
    if (this.data === 'private') throw Error('Read excluded content')
    return this.data.slice(start, start + count)
  }
}

class Tag {
  children: (Tag | Leaf)[]
  constructor(private name: string, private attrs: Record<string, string> = {}, ...children: (Tag | string)[]) {
    this.children = children.map(child => typeof child === 'string' ? new Leaf(child) : child)
  }
  get localName() { return this.name }
  get namespaceURI() { return 'http://www.w3.org/1999/xhtml' }
  getAttribute(key: string) {
    if (key === 'value') throw Error('Read control value')
    return this.attrs[key] ?? null
  }
  get textContent(): never { throw Error('Read whole subtree') }
}

class Page extends Tag {
  constructor(private base: string, children: Tag[]) { super('document', {}, ...children) }
  get URL() { return source }
  get baseURI() { return this.base }
  get designMode() { return 'off' }
  createTreeWalker(root: Tag) {
    const stack: { parent: Tag; index: number }[] = []
    return {
      currentNode: root as Tag | Leaf,
      firstChild() {
        const parent = this.currentNode
        if (!(parent instanceof Tag) || !parent.children.length) return null
        stack.push({ parent, index: 0 })
        return this.currentNode = parent.children[0]!
      },
      nextSibling() {
        const cursor = stack.at(-1)!
        const next = cursor.parent.children[++cursor.index]
        return next ? this.currentNode = next : null
      },
      parentNode() { return this.currentNode = stack.pop()!.parent },
    }
  }
}

beforeEach(() => {
  vi.stubGlobal('Text', Leaf)
  vi.stubGlobal('Element', Tag)
  vi.stubGlobal('Document', Page)
  vi.stubGlobal('Node', Page)
})
afterEach(() => vi.unstubAllGlobals())

const a = (href: string, text = '') => new Tag('a', { href }, text)
function snapshot(children: Tag[], base = source, max = limits) {
  vi.stubGlobal('document', new Page(base, children))
  return extractLinks(source, max)!
}
function read(children: Tag[], base = source) {
  return parseResults(snapshot(children, base), source)!
}

describe('document extraction', () => {
  it.each([
    ['/about', 'https://example.com/about', 'Internal'],
    ['guide.html', 'https://example.com/docs/guide.html', 'Internal'],
    ['../help', 'https://example.com/help', 'Internal'],
    ['//cdn.example.com/a', 'https://cdn.example.com/a', 'External'],
    ['?a=2&a=1#here', source + '?a=2&a=1#here', 'Internal'],
    ['#usage', source + '#usage', 'Anchor'], ['#', source + '#', 'Anchor'], ['', source, 'Internal'],
    [source + '#x', source + '#x', 'Anchor'],
    ['http://EXAMPLE.com:8080/a', 'http://example.com:8080/a', 'Internal'],
    ['https://bücher.test/%20', 'https://xn--bcher-kva.test/%20', 'External'],
    ['mailto:x@test.org', 'mailto:x@test.org', 'Email'], ['tel:+12', 'tel:+12', 'Telephone'],
  ])('resolves %s and retains its declaration', (href, url, category) => {
    expect(read([a(href)]).links[0]).toMatchObject({ originalHref: href, url, category })
    expect(canOpen(url)).toBe(/^https?:/.test(url))
  })

  it('resolves against the base but classifies against the document', () => {
    const links = read([a('#local'), a('file'), a(source + '#x')], 'https://other.test/base/').links
    expect(links.map(link => [link.category, link.url])).toEqual([
      ['External', 'https://other.test/base/#local'], ['External', 'https://other.test/base/file'], ['Anchor', source + '#x'],
    ])
    expect(parseResults(snapshot([a('#a')]), source + '#b')?.links[0]?.category).toBe('Anchor')
  })

  it.each(['  JaVaScript:alert(1)', 'data:text/plain,a', 'vbscript:x', 'blob:https://x.test/id',
    'file:///private', 'chrome://settings', 'chrome-extension://id/', 'edge://settings', 'about:blank',
    'app:test', 'https://user:pass@x.test/', 'http://user@example.com', 'https://[bad'])('rejects %s', href => {
    expect(snapshot([a(href)])).toEqual({ links: [], skipped: 1, partial: false })
    expect(canOpen(href)).toBe(false)
  })

  it('uses fallback labels, tracks empty attributes and never reads controls or editable subtrees', () => {
    const { links } = read([
      new Tag('a'), new Tag('a', { href: '/', download: '', target: '_blank', rel: 'nofollow' },
        ' Hello ', new Tag('b', {}, ' 世界\n'), ...['input', 'textarea', 'script', 'select'].map(name => new Tag(name, {}, 'private'))),
      new Tag('a', { href: '//cdn.test', download: 'a.txt', 'aria-label': 'Link' }, new Tag('img', { alt: 'Icon' })),
      new Tag('a', { href: '/x', title: 'Title' }, new Tag('img', { alt: 'Photo' })),
      new Tag('area', { href: '/map', alt: 'Map' }), new Tag('a', { href: '/t', title: 'Title' }), a('/empty'),
      new Tag('div', { contenteditable: '' }, a('/private', 'private')), new Tag('iframe', {}, a('/frame', 'private')),
    ])
    expect(links.map(link => link.text)).toEqual(['Hello 世界', 'Link', 'Photo', 'Map', 'Title', ''])
    expect(links[0]).toMatchObject({ category: 'Internal', download: '', target: '_blank', rel: 'nofollow' })
    expect(links[1]).toMatchObject({ category: 'External', download: 'a.txt' })
    expect(links[2]?.download).toBeNull()
  })

  it('checks source identity before walking', () => {
    snapshot([])
    expect(extractLinks(source + '?new', limits)).toBeNull()
  })
})

describe('resource and validation boundaries', () => {
  it.each([-1, 0, 1])('checks URL and field caps at offset %i', delta => {
    const href = source.padEnd(limits.url + delta, 'a')
    const label = 'b'.repeat(limits.metadata + delta)
    const result = snapshot([a(href), new Tag('a', { href: '/short', rel: label }, label)])
    expect(result.skipped).toBe(Number(delta > 0))
    expect(result.partial).toBe(delta > 0)
    expect(result.links.at(-1)).toMatchObject({ text: label.slice(0, 500), rel: label.slice(0, 500), truncated: delta > 0 })
    if (delta <= 0) expect(result.links[0]?.url).toBe(href)
  })

  it('skips relative URLs that overflow only after resolution', () => {
    expect(snapshot([a('x'.repeat(limits.url))])).toMatchObject({ links: [], skipped: 1, partial: true })
  })

  it('stops at inspection and occurrence budgets only when another link exists', () => {
    for (const [href, limit] of [['javascript:x', limits.inspected], ['/a', limits.occurrences]] as const) {
      const children = Array.from({ length: limit }, () => a(href))
      expect(snapshot(children).partial).toBe(false)
      const result = snapshot([...children, a('/extra')])
      expect(result.partial).toBe(true)
      expect(result.links.length + result.skipped).toBe(limit)
    }
  })

  it('bounds label traversal and stops deep scans without losing earlier rows', () => {
    const label = new Tag('a', { href: '/' }, ...Array.from({ length: limits.labelNodes + 1 }, () => 'x'))
    expect(snapshot([label]).links[0]?.truncated).toBe(true)
    expect(snapshot([a('/'), new Tag('div'), a('/later')], source, { ...limits, nodes: 4 }))
      .toMatchObject({ links: [{ position: 1 }], partial: true })
  })

  it('counts UTF-8 and escaping before accepting each whole entry', () => {
    const children = [a('/a', '😀"'), a('/b')]
    const first = snapshot(children).links[0]!
    const bytes = 129 + new TextEncoder().encode(JSON.stringify(first)).length
    expect(snapshot(children, source, { ...limits, bytes })).toEqual({ links: [first], skipped: 0, partial: true })
    expect(snapshot(children, source, { ...limits, bytes: bytes - 1 }).links).toEqual([])
    const large = snapshot(Array.from({ length: 200 }, () => a(source.padEnd(8000, 'a'))))
    expect(large.partial).toBe(true)
    expect(new TextEncoder().encode(JSON.stringify(large)).length).toBeLessThan(limits.bytes)
    expect(parseResults(large, source)).toBeDefined()
    const links = [...large.links, { ...large.links[0], position: large.links.length + 1 }]
    expect(parseResults({ ...large, links }, source)).toBeUndefined()
  })

  it('rejects malformed or reordered boundary messages', () => {
    const data = snapshot([a('/a')])
    const first = data.links[0]!
    for (const patch of [{ url: 'javascript:x' }, { position: -1 }, { text: 'x'.repeat(501) }, { extra: true },
      { target: 1 }, { truncated: null }, { originalHref: false }]) {
      expect(parseResults({ ...data, links: [{ ...first, ...patch }] }, source)).toBeUndefined()
    }
    expect(parseResults({ ...data, links: [first, first] }, source)).toBeUndefined()
    expect(parseResults({ ...data, skipped: Infinity }, source)).toBeUndefined()
  })
})

describe('snapshot filters and selection', () => {
  it('retains URL distinctions and filters before deduplication', () => {
    const results = read([a('/a', 'First'), a('https://example.com/a', 'Later ÉCOLE'), a('/a/'),
      a('/a?q=1&q=2'), a('/a?q=2&q=1'), a('/a?q=2'), a('/a#one'), a('/a#two'), a('http://example.com/a')])
    expect(results.unique).toBe(8)
    const options = { ...defaults, deduplicate: true }
    expect(filterLinks(results.links, options).map(link => link.position)).toEqual([1, 3, 4, 5, 6, 7, 8, 9])
    expect(filterLinks(results.links, { ...options, query: 'école' })).toEqual([results.links[1]])
    expect(filterLinks(results.links, defaults)).toEqual(results.links)
    expect(results.links).toHaveLength(9)
  })

  it('combines original href, hostname, download and category filters', () => {
    const { links } = read([a('../file'), new Tag('a', { href: '//other.test/file', download: '' }), a('mailto:a@b')])
    expect(filterLinks(links, { ...defaults, query: '../' })).toEqual([links[0]])
    for (const category of ['Download', 'External', '']) {
      expect(filterLinks(links, { ...defaults, category, host: 'other.test', query: 'OTHER.TEST/FILE' })).toEqual([links[1]])
    }
    expect(filterLinks(links, { ...defaults, category: 'Anchor' })).toEqual([])
  })

  it('selects across batches by occurrence, drops hidden IDs and returns document order', () => {
    const results = read(Array.from({ length: limits.batch + 1 }, (_, i) => a('/a', String(i))))
    const all = select(results.links)
    expect(all.size).toBe(101)
    const ids = toggle(toggle(new Set(), 101), 1)
    expect(scoped(results, results.links, ids, 'Selected').map(link => link.position)).toEqual([1, 101])
    expect(toggle(ids, 1)).toEqual(new Set([101]))
    const visible = filterLinks(results.links, { ...defaults, deduplicate: true })
    expect(select(visible, all)).toEqual(new Set([1]))
    expect(scoped(results, visible, all, 'All')).toHaveLength(101)
    expect(scoped(results, visible, all, 'Filtered')).toEqual(visible)
    expect(scoped(results, visible, all, 'Selected')).toEqual(visible)
    expect(scoped(results, visible, new Set(), 'Selected')).toEqual([])
  })
})
