import { limits } from './extract-images'

export const previewLimits = { concurrent: 4, bytes: 5 * 1024 * 1024, timeout: 10_000, retries: 0 } as const

// Accept DNS names only. URL parsing canonicalizes alternate numeric IP forms.
// Even a public-looking name can resolve to a private address.
const localName = /(?:^|\.)(?:localhost|local|localdomain|lan|home|internal|intranet|corp|private|arpa|onion|invalid)$/

export function previewUrl(value: string) {
  if (value.length > limits.url || !/^https:\/\/[^/@\\?#]+(?:[/?#]|$)/i.test(value) ||
      /[\s\\\x00-\x1f\x7f]|%(?![\da-f]{2})/i.test(value)) return
  const url = URL.parse(value)
  if (!url || url.protocol !== 'https:' || url.username || url.password) return
  url.hash = ''
  // URL.search alone misses a bare '?'.
  if (url.href.includes('?') || url.href.length > limits.url) return
  const host = url.hostname.replace(/\.$/, '')
  if (host.length > 253 || !host.includes('.') || localName.test(host) || /^[\d.]+$/.test(host)) return
  if (!host.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) return
  return url.href
}

function matches(bytes: Uint8Array, type: string) {
  const header = String.fromCharCode(...bytes.subarray(0, 16))
  switch (type) {
    case 'image/png': return header.startsWith('\x89PNG\r\n\x1a\n')
    case 'image/jpeg': return header.startsWith('\xff\xd8\xff')
    case 'image/webp': return header.startsWith('RIFF') && header.slice(8, 12) === 'WEBP'
    case 'image/gif': return /^GIF8[79]a/.test(header)
    case 'image/avif': {
      if (bytes.length < 16 || !/^ftypavi[fs]$/.test(header.slice(4, 12))) return false
      const boxSize = new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0)
      return boxSize >= 16 && boxSize <= bytes.length && boxSize % 4 === 0
    }
    default: return false
  }
}

async function raster(response: Response, signal: AbortSignal) {
  const type = response.headers.get('Content-Type')?.split(';')[0]?.trim().toLowerCase()
  if (!response.ok || response.redirected || !['basic', 'cors', 'default'].includes(response.type) ||
      !type || !/^image\/(png|jpeg|webp|gif|avif)$/.test(type) || !response.body ||
      Number(response.headers.get('Content-Length')) > previewLimits.bytes) throw new Error()

  const reader = response.body.getReader()
  const cancel = () => { void reader.cancel().catch(() => {}) }
  signal.addEventListener('abort', cancel)
  try {
    // Bound allocation even for streams of tiny chunks or misleading lengths.
    const bytes = new Uint8Array(previewLimits.bytes)
    let size = 0
    while (true) {
      const { done, value } = await reader.read()
      signal.throwIfAborted()
      if (done) break
      if (value.byteLength > bytes.length - size) {
        cancel()
        throw new Error()
      }
      bytes.set(value, size)
      size += value.byteLength
    }
    const data = bytes.subarray(0, size)
    if (!matches(data, type)) throw new Error()
    return new Blob([data], { type })
  } finally {
    signal.removeEventListener('abort', cancel)
    reader.releaseLock()
  }
}

// Retain only a static, bounded PNG, never the downloaded file or full bitmap.
async function thumbnail(blob: Blob, signal: AbortSignal) {
  signal.throwIfAborted()
  const bitmap = await createImageBitmap(blob)
  try {
    signal.throwIfAborted()
    const scale = Math.min(1, 112 / Math.max(bitmap.width, bitmap.height))
    const canvas = new OffscreenCanvas(Math.max(1, Math.round(bitmap.width * scale)),
      Math.max(1, Math.round(bitmap.height * scale)))
    const context = canvas.getContext('2d')
    if (!context) throw new Error()
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return canvas.convertToBlob({ type: 'image/png' })
  } finally {
    bitmap.close()
  }
}

export async function loadPreview(value: string, signal: AbortSignal) {
  const url = previewUrl(value)
  if (!url) throw new Error()
  signal.throwIfAborted()
  const request = new AbortController()
  const abort = () => request.abort()
  signal.addEventListener('abort', abort)
  const timer = setTimeout(abort, previewLimits.timeout)
  let blob: Blob
  try {
    const response = await fetch(url, {
      method: 'GET', mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer',
      redirect: 'error', cache: 'no-store', signal: request.signal,
    })
    request.signal.throwIfAborted()
    blob = await raster(response, request.signal)
    request.signal.throwIfAborted()
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', abort)
    abort()
  }
  return thumbnail(blob, signal)
}
