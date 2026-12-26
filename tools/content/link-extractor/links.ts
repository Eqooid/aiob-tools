import { limits, type Entry, type Snapshot } from './extract-links'

export const categories = ['Internal', 'External', 'Anchor', 'Email', 'Telephone'] as const
export type Link = Entry & { category: typeof categories[number]; hostname: string; protocol: string }
export type Results = Omit<Snapshot, 'links'> & { links: Link[]; unique: number }

export function destination(value: string) {
  if (typeof value !== 'string' || value.length > limits.url) return
  const url = URL.parse(value)
  if (url && url.href === value && !url.username && !url.password &&
    ['http:', 'https:', 'mailto:', 'tel:'].includes(url.protocol)) return url
}

export function canOpen(value: string) {
  const url = destination(value)
  return url?.protocol === 'http:' || url?.protocol === 'https:'
}

function classify(url: URL, page: URL): Link['category'] {
  if (url.protocol === 'mailto:') return 'Email'
  if (url.protocol === 'tel:') return 'Telephone'
  if (url.href.includes('#') && url.href.split('#', 1)[0] === page.href.split('#', 1)[0]) return 'Anchor'
  return url.hostname === page.hostname ? 'Internal' : 'External'
}

function record(value: unknown, fields: number): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === fields
}

function metadata(value: unknown) {
  return typeof value === 'string' && value.length <= limits.metadata
}

function validEntry(item: unknown, previous: number): item is Entry {
  return record(item, 8) && typeof item.position === 'number' && Number.isInteger(item.position) &&
    item.position > previous && item.position <= limits.inspected && metadata(item.text) &&
    typeof item.originalHref === 'string' && item.originalHref.length <= limits.url &&
    typeof item.url === 'string' && item.url.length <= limits.url && typeof item.truncated === 'boolean' &&
    [item.target, item.rel, item.download].every(value => value === null || metadata(value))
}

// Only accept bounded, ordered, canonical URLs from the isolated main frame.
export function parseResults(value: unknown, source: string): Results | undefined {
  if (!record(value, 3) || !Array.isArray(value.links) || value.links.length > limits.occurrences ||
    typeof value.skipped !== 'number' || !Number.isSafeInteger(value.skipped) || value.skipped < 0 ||
    value.skipped + value.links.length > limits.inspected || typeof value.partial !== 'boolean') return
  const page = destination(source)
  if (!page || !canOpen(source)) return
  const links: Link[] = []
  const seen = new Set<string>()
  const encoder = new TextEncoder()
  let bytes = 128
  let previous = 0
  for (const item of value.links) {
    if (!validEntry(item, previous)) return
    bytes += encoder.encode(JSON.stringify(item)).length + 1
    if (bytes > limits.bytes) return
    const url = destination(item.url)
    if (!url) return
    previous = item.position
    seen.add(item.url)
    links.push({ ...item, category: classify(url, page), hostname: url.hostname, protocol: url.protocol })
  }
  if (previous > links.length + value.skipped) return
  return { links, skipped: value.skipped, partial: value.partial, unique: seen.size }
}

export const defaults = { query: '', category: '', host: '', deduplicate: false }
export type Filters = typeof defaults

export function filterLinks(links: Link[], filters: Filters) {
  const { category, host, deduplicate } = filters
  const query = filters.query.trim().toLowerCase()
  const seen = new Set<string>()
  return links.filter(link => {
    if (category === 'Download' ? link.download === null : category && link.category !== category) return false
    if (host && host !== link.hostname) return false
    if (query && ![link.text, link.url, link.originalHref, link.hostname].some(s => s.toLowerCase().includes(query))) return false
    if (!deduplicate) return true
    if (seen.has(link.url)) return false
    seen.add(link.url)
    return true
  })
}

export function select(links: Link[], previous?: Set<number>) {
  return new Set(links.filter(link => !previous || previous.has(link.position)).map(link => link.position))
}

export function toggle(ids: Set<number>, position: number) {
  const next = new Set(ids)
  if (next.has(position)) next.delete(position)
  else next.add(position)
  return next
}

export function scoped(results: Results, visible: Link[], ids: Set<number>, scope: string) {
  if (scope === 'All') return results.links
  if (scope === 'Filtered') return visible
  return visible.filter(link => ids.has(link.position))
}
