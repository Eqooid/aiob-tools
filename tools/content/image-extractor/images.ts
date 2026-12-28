import { limits, type Entry, type Snapshot } from './extract-images'

export function destination(value: unknown) {
  if (typeof value !== 'string' || value.length > limits.url) return
  const url = URL.parse(value)
  if (url && url.href === value && !url.username && !url.password &&
      (url.protocol === 'http:' || url.protocol === 'https:')) return url
}

export function identify(url: URL) {
  let filename = url.pathname.split('/').pop() || null
  if (filename) {
    try { filename = decodeURIComponent(filename) } catch { /* Keep malformed escapes readable. */ }
  }
  const extension = filename?.match(/\.(jpe?g|png|webp|avif|gif|svg|bmp|ico)$/i)?.[1]?.toUpperCase()
  return { filename, hostname: url.hostname, format: extension === 'JPG' ? 'JPEG' : extension ?? 'Unknown' }
}

export function dimensions(width: number | null, height: number | null) {
  if (!width || !height || width < 0 || height < 0 || !Number.isSafeInteger(width) || !Number.isSafeInteger(height))
    return { ratio: null, orientation: 'Unknown' }
  let a = width
  let b = height
  while (b) [a, b] = [b, a % b]
  return {
    ratio: width / a + ':' + height / a,
    orientation: width === height ? 'Square' : width > height ? 'Landscape' : 'Portrait',
  }
}

function describe(entry: Entry, url: URL) {
  const size = dimensions(entry.naturalWidth, entry.naturalHeight)
  const status = !entry.complete ? 'Pending' : size.ratio ? 'Loaded' : 'Unavailable'
  return { ...entry, ...identify(url), ...size, status }
}

export type ImageRecord = ReturnType<typeof describe>
export type Results = Omit<Snapshot, 'images'> & { images: ImageRecord[]; unique: number }

function fields(value: unknown, count: number): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === count
}

function text(value: unknown, max: number) {
  return value === null || (typeof value === 'string' && value.length <= max)
}

// The document base stays in the page. A neutral HTTP(S) base lets us check
// explicit authorities (including //host) without retaining source context.
const validationBase = 'https://example.invalid/'
export function validOriginalSrc(value: unknown, status: unknown) {
  if (status !== 'available') {
    return value === null && (status === 'absent' || status === 'omitted' || status === 'oversized')
  }
  if (typeof value !== 'string' || value.length > limits.url) return false
  if (value === '') return true
  if (!value.trim()) return false
  // Parse explicit schemes independently so the placeholder cannot turn an
  // invalid authority into a relative path. Keep the base short for long paths.
  const explicit = /^[\x00-\x20]*https?:/i.test(value.replace(/[\t\n\r]/g, ''))
  const url = explicit ? URL.parse(value) : URL.parse(value, 'http://a/')
  return !!url && url.href.length <= limits.url && !url.username && !url.password &&
    (url.protocol === 'http:' || url.protocol === 'https:')
}

export function validSrcset(value: unknown, status: unknown) {
  if (status !== 'available') {
    return value === null && (status === 'absent' || status === 'omitted' || status === 'oversized')
  }
  if (typeof value !== 'string' || value.length > limits.srcset) return false
  if (!value) return true
  const candidate = new RegExp(limits.candidate, 'y')
  for (let i = 0; i < limits.candidates; i++) {
    const match = candidate.exec(value)
    if (!match) return false
    const [, raw, descriptor, comma] = match
    if (!raw || (!descriptor && (i || comma))) return false
    const url = URL.parse(raw, validationBase)
    if (!url || url.href.length > limits.url || url.username || url.password ||
        !['http:', 'https:'].includes(url.protocol)) return false
    if (!comma) return true
  }
  return false
}

function valid(item: unknown, previous: number): item is Entry {
  return fields(item, 17) && typeof item.position === 'number' && Number.isInteger(item.position) &&
    item.position > previous && item.position <= limits.inspected &&
    validOriginalSrc(item.originalSrc, item.originalSrcStatus) && validSrcset(item.srcset, item.srcsetStatus) &&
    (item.sourceType === 'currentSrc' || (item.sourceType === 'src' && typeof item.originalSrc === 'string' && !!item.originalSrc.trim())) &&
    [item.alt, item.title, item.loading].every(v => text(v, limits.metadata)) &&
    [item.naturalWidth, item.naturalHeight].every(v => v === null || (typeof v === 'number' && Number.isSafeInteger(v) && v > 0)) &&
    [item.renderedWidth, item.renderedHeight].every(v => v === null || (typeof v === 'number' && Number.isFinite(v) && v >= 0)) &&
    [item.complete, item.truncated, item.insidePicture].every(v => typeof v === 'boolean')
}

export function parseResults(value: unknown): Results | undefined {
  if (!fields(value, 3) || !Array.isArray(value.images) || value.images.length > limits.occurrences ||
      typeof value.partial !== 'boolean' || typeof value.skipped !== 'number' || !Number.isInteger(value.skipped) ||
      value.skipped < 0 || value.skipped + value.images.length > limits.inspected) return
  const images: ImageRecord[] = []
  const seen = new Set<string>()
  const encoder = new TextEncoder()
  let bytes = 128
  let previous = 0
  for (const item of value.images) {
    if (!valid(item, previous)) return
    const url = destination(item.url)
    if (!url) return
    bytes += encoder.encode(JSON.stringify(item)).length + 1
    if (bytes > limits.bytes) return
    previous = item.position
    seen.add(item.url)
    images.push(describe(item, url))
  }
  if (previous > images.length + value.skipped) return
  return { images, unique: seen.size, skipped: value.skipped, partial: value.partial }
}

export const defaults = {
  query: '', host: '', format: '', orientation: '', width: '', height: '', missing: false, hide: false,
}
export type Filters = typeof defaults

export function minimum(input: string) {
  if (!input) return 0
  return /^\d+$/.test(input) && Number.isSafeInteger(Number(input)) ? Number(input) : NaN
}

export function filterImages(images: ImageRecord[], filters: Filters) {
  const { host, format, orientation, missing, hide } = filters
  const width = minimum(filters.width)
  const height = minimum(filters.height)
  if (Number.isNaN(width) || Number.isNaN(height)) return []
  const query = filters.query.trim().toLowerCase()
  const seen = new Set<string>()
  return images.filter(image => {
    if ((host && image.hostname !== host) || (format && image.format !== format) ||
        (orientation && image.orientation !== orientation) || (missing && image.alt !== null) ||
        (image.naturalWidth ?? 0) < width || (image.naturalHeight ?? 0) < height) return false
    if (query && ![image.filename, image.url, image.hostname, image.alt, image.title]
      .some(value => value?.toLowerCase().includes(query))) return false
    if (!hide) return true
    if (seen.has(image.url)) return false
    seen.add(image.url)
    return true
  })
}

export function select(images: ImageRecord[], previous?: Set<number>) {
  return new Set(images.map(image => image.position).filter(id => !previous || previous.has(id)))
}

export function scoped(all: ImageRecord[], filtered: ImageRecord[], ids: Set<number>, scope: string) {
  if (scope === 'All') return all
  if (scope === 'Filtered') return filtered
  return filtered.filter(image => ids.has(image.position))
}
