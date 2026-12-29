import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { loadPreview, previewLimits, previewUrl } from './image-preview'
import { previewQueue } from './preview-queue'

const url = 'https://cdn.example.test/photo'
const png = '\x89PNG\r\n\x1a\n'
const avif = '\0\0\0\x20ftypavif\0\0\0\0avifmif1miafMA1B'
const fetchMock = vi.fn<typeof fetch>()
const decode = vi.fn()
const close = vi.fn()
const revoke = vi.fn()
const create = vi.fn()
const load = (value = url) => loadPreview(value, new AbortController().signal)
const flush = () => vi.advanceTimersByTimeAsync(0)

function response(data = png, type = 'image/png', length?: string) {
  const headers = new Headers()
  if (type) headers.set('Content-Type', type)
  if (length) headers.set('Content-Length', length)
  return new Response(Uint8Array.from(data, c => c.charCodeAt(0)), { headers })
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', fetchMock.mockReset().mockImplementation(async () => response()))
  vi.stubGlobal('createImageBitmap', decode.mockReset().mockResolvedValue({ width: 800, height: 400, close }))
  vi.stubGlobal('OffscreenCanvas', class {
    constructor(width: number, height: number) {
      expect([width, height]).toEqual([112, 56])
    }
    getContext() { return { drawImage: vi.fn() } }
    async convertToBlob() { return new Blob(['thumbnail'], { type: 'image/png' }) }
  })
  vi.spyOn(URL, 'createObjectURL').mockImplementation(create.mockReturnValue('blob:local'))
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(revoke)
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it('normalizes the primary HTTPS URL and strips fragments only', () => {
  expect(previewUrl('HTTPS://CDN.Example.test:443/photo#?part')).toBe(url)
  expect(previewUrl(url)).toBe(url)
})

it.each([
  'http://example.test', '/relative', 'bad', 'https:example.test', 'https://bad host', 'https://bad..host',
  'https://me@example.test', 'https://:secret@example.test', url + '?', url + '?token#x',
  'javascript:alert(1)', 'data:image/png,abc', 'blob:' + url, 'file:///a', 'ftp://example.test',
  'chrome://settings', 'chrome-extension://abc/a', 'edge://settings', 'about:blank',
  ...['localhost', 'cdn.LOCALHOST.', 'printer', 'a.local', 'a.lan.', 'a.home.arpa', 'a.internal',
    '127.0.0.1', '127.1', '0x7f000001', '2130706433', '0177.0.0.1', '10.0.0.1', '192.168.0.1',
    '172.17.0.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '192.0.2.1', '224.0.0.2',
    '[::]', '[::1]', '[fc00::1]', '[fe80::1]', '[::ffff:127.0.0.1]', '[::ffff:c0a8:1]']
    .map(host => 'https://' + host + '/image'),
])('refuses %s before dispatch', async value => {
  expect(previewUrl(value)).toBeUndefined()
  await expect(load(value)).rejects.toThrow()
  expect(fetchMock).not.toHaveBeenCalled()
})

it('issues one credential-free GET with no custom headers, redirects or referrer', async () => {
  await load()
  expect(fetchMock.mock.calls).toEqual([[url, {
    method: 'GET', mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer',
    redirect: 'error', cache: 'no-store', signal: expect.any(AbortSignal),
  }]])
  expect(vi.getTimerCount()).toBe(0)
})

it('aborts while waiting for headers and clears the deadline', async () => {
  fetchMock.mockImplementationOnce((_, options) => new Promise((_, reject) => {
    options!.signal!.addEventListener('abort', () => reject(new Error()))
  }))
  const result = expect(load()).rejects.toThrow()
  await vi.advanceTimersByTimeAsync(previewLimits.timeout)
  await result
  expect(fetchMock).toHaveBeenCalledOnce()
  expect(vi.getTimerCount()).toBe(0)
})

it.each([
  ['IMAGE/PNG; charset=binary', png], ['image/jpeg', '\xff\xd8\xff'], ['image/gif', 'GIF89a'],
  ['image/webp', 'RIFF1234WEBP'], ['image/avif', avif],
  ['image/avif', '\0\0\0\x18ftypavis\0\0\0\x01avismsf1'],
  ['IMAGE/AVIF; charset=binary', avif + '\0\0\0\x08free'],
])('checks the %s signature and downscales the mocked bitmap', async (type, data) => {
  fetchMock.mockResolvedValue(response(data, type, 'invalid'))
  expect((await load()).type).toBe('image/png')
  expect(decode).toHaveBeenCalledOnce()
  expect(close).toHaveBeenCalledOnce()
})

it.each([
  ['empty body', ''],
  ['truncated box identifier', avif.slice(0, 7)],
  ['missing minor version', '\0\0\0\x18ftypavif'],
  ['partial minor version', avif.slice(0, 15)],
  ['missing box identifier', avif.replace('ftyp', '\0\0\0\0')],
  ['incorrect box identifier', avif.replace('ftyp', 'free')],
  ['unsupported major brand with avif compatibility', avif.replace('ftypavif', 'ftypmif1')],
  ['misplaced major brand', avif.replace('ftypavif', 'ftyp avif')],
  ['embedded signature', 'unrelated text: ftypavif'],
  ['undersized box', avif.replace('\x20', '\x0c')],
  ['partial compatible brand', avif.replace('\x20', '\x1f')],
  ['truncated box', avif.slice(0, -4)],
  ['PNG', png], ['JPEG', '\xff\xd8\xff'], ['HTML', '<html>'], ['SVG', '<svg/>'],
])('rejects an AVIF response before decoding: %s', async (_, data) => {
  fetchMock.mockResolvedValue(response(data, 'image/avif'))
  await expect(load()).rejects.toThrow()
  expect(decode).not.toHaveBeenCalled()
})

it('isolates AVIF decoder failure without creating a preview URL', async () => {
  fetchMock.mockResolvedValueOnce(response(avif, 'image/avif'))
  decode.mockRejectedValueOnce(new Error())
  const queue = previewQueue()
  const listener = vi.fn()
  queue.subscribe(url, listener)
  await flush()
  expect(decode).toHaveBeenCalledOnce()
  expect(listener).toHaveBeenLastCalledWith('failed')
  expect(create).not.toHaveBeenCalled()
  queue.stop()
})

it.each([
  ['image/svg+xml', '<svg/>'], ['text/html', '<html>'], ['image/bmp', 'BM'], ['', png],
  ['image/png', ''], ['image/png', '<svg/>'], ['image/jpeg', png], ['image/png', 'GIF87a'],
])('rejects unsupported, missing or inconsistent content (%s)', async (type, data) => {
  fetchMock.mockResolvedValue(response(data, type))
  await expect(load()).rejects.toThrow()
  expect(decode).not.toHaveBeenCalled()
})

it('rejects opaque, redirected, unreadable and unsuccessful responses and decode errors', async () => {
  for (const res of [Object.defineProperty(response(), 'type', { value: 'opaque' }),
    Object.defineProperty(response(), 'redirected', { value: true }), new Response(null),
    new Response(null, { status: 403 })]) {
    fetchMock.mockResolvedValueOnce(res)
    await expect(load()).rejects.toThrow()
  }
  decode.mockRejectedValueOnce(new Error())
  await expect(load()).rejects.toThrow()
  expect(decode).toHaveBeenCalledOnce()
  expect(create).not.toHaveBeenCalled()
})

it('checks declared size and cancels a stream that exceeds the exact byte boundary', async () => {
  fetchMock.mockResolvedValueOnce(response(png, 'image/png', String(previewLimits.bytes + 1)))
  await expect(load()).rejects.toThrow()
  const cancel = vi.fn()
  for (const extra of [false, true]) {
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(Uint8Array.from(png, c => c.charCodeAt(0)))
        controller.enqueue(new Uint8Array(previewLimits.bytes - png.length))
        if (extra) controller.enqueue(new Uint8Array(1))
        else controller.close()
      },
      cancel,
    })
    fetchMock.mockResolvedValueOnce(new Response(stream, { headers: { 'Content-Type': 'image/png', 'Content-Length': '1' } }))
    if (extra) await expect(load()).rejects.toThrow()
    else await load()
  }
  expect(cancel).toHaveBeenCalledOnce()
  expect(decode).toHaveBeenCalledOnce()
})

it('stays idle until subscribed and shares only visible resources, including normalized duplicates', async () => {
  const queue = previewQueue()
  const first = vi.fn(), second = vi.fn()
  await flush()
  queue.subscribe(url + '?', first)
  expect(first).toHaveBeenCalledWith('unsupported')
  expect(fetchMock).not.toHaveBeenCalled()
  const leave = queue.subscribe(url, first)!
  const last = queue.subscribe(url + '#two', second)!
  await flush()
  expect(fetchMock).toHaveBeenCalledOnce()
  expect(create).toHaveBeenCalledOnce()
  for (const listener of [first, second]) expect(listener).toHaveBeenLastCalledWith({ src: 'blob:local' })
  leave()
  expect(revoke).not.toHaveBeenCalled()
  last()
  expect(revoke).toHaveBeenCalledOnce()
  queue.subscribe(url, first)
  await flush()
  expect(fetchMock).toHaveBeenCalledTimes(2)
  queue.renderFailed(url, 'blob:local')
  expect(first).toHaveBeenLastCalledWith('failed')
  queue.stop()
  expect(revoke).toHaveBeenCalledTimes(2)
})

it('caps active loads at four and releases slots after CORS failure and body timeout without retries', async () => {
  const queue = previewQueue()
  const listener = vi.fn()
  const cancel = vi.fn()
  fetchMock.mockRejectedValueOnce(new TypeError('CORS'))
  for (let i = 0; i < 4; i++) fetchMock.mockResolvedValueOnce(new Response(
    new ReadableStream({ cancel }), { headers: { 'Content-Type': 'image/png' } }))
  const leave = queue.subscribe(url, listener)!
  for (let i = 1; i <= 5; i++) queue.subscribe(url + i, vi.fn())
  await flush()
  expect(fetchMock).toHaveBeenCalledTimes(5)
  expect(listener).toHaveBeenLastCalledWith('failed')
  leave()
  queue.subscribe(url, listener)
  await vi.advanceTimersByTimeAsync(previewLimits.timeout)
  expect(cancel).toHaveBeenCalledTimes(4)
  expect(fetchMock).toHaveBeenCalledTimes(6)
  expect(create).toHaveBeenCalledOnce()
  queue.stop()
  expect(revoke).toHaveBeenCalledOnce()
  expect(vi.getTimerCount()).toBe(0)
})

it('drops queued and active subscriptions on filtering, disable or workspace disposal', async () => {
  const queue = previewQueue()
  fetchMock.mockImplementation(async (_, options) => new Promise((_, reject) => {
    options!.signal!.addEventListener('abort', () => reject(new Error()))
  }))
  const leaves = Array.from({ length: 6 }, (_, i) => queue.subscribe(url + i, vi.fn())!)
  await flush()
  expect(fetchMock).toHaveBeenCalledTimes(4)
  leaves[4]!()
  leaves[0]!()
  await flush()
  expect(fetchMock.mock.calls[4]?.[0]).toBe(url + '5')
  queue.stop()
  await flush()
  expect(fetchMock.mock.calls.every(([, options]) => options?.signal?.aborted)).toBe(true)
  expect(vi.getTimerCount()).toBe(0)
})

it('disposes queued work before dispatch and tolerates repeated cleanup', async () => {
  const queue = previewQueue()
  const leave = queue.subscribe(url, vi.fn())!
  leave()
  queue.subscribe(url, vi.fn())
  queue.stop()
  queue.stop()
  queue.subscribe(url, vi.fn())
  await flush()
  expect(fetchMock).not.toHaveBeenCalled()
})

it('ignores late decoding across rapid reactivation, tab invalidation or snapshot replacement', async () => {
  const stale = vi.fn()
  const pending = Promise.withResolvers<ImageBitmap>()
  decode.mockReturnValueOnce(pending.promise)
  const old = previewQueue()
  old.subscribe(url, stale)
  await flush()
  old.stop()
  const next = previewQueue()
  next.subscribe(url, vi.fn())
  await flush()
  pending.resolve({ close, width: 800, height: 400 })
  await flush()
  expect(stale).toHaveBeenLastCalledWith('loading')
  expect(close).toHaveBeenCalledTimes(2)
  expect(create).toHaveBeenCalledOnce()
  next.stop()
  expect(revoke).toHaveBeenCalledOnce()
})
