import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { imageSession, changed, type State } from './session'
import { extractImages, limits, type Entry } from './extract-images'
import { parseResults } from './images'
import { csv, plain } from './export-images'
import { exportName } from '../../../lib/export-file'

const api = vi.hoisted(() => ({ scripting: { executeScript: vi.fn() }, tabs: { create: vi.fn() } }))
vi.mock('wxt/browser', () => ({ browser: api }))
const page = { kind: 'ready', tabId: 5, windowId: 3, url: 'https://test.test/', hostname: 'test.test', protocol: 'HTTPS' } as const
const entry: Entry = {
  position: 1, url: page.url + 'a.jpg', originalSrc: 'a.jpg', sourceType: 'src', naturalWidth: null, naturalHeight: null,
  renderedWidth: 0, renderedHeight: 0, alt: null, title: null, loading: null, srcset: null,
  originalSrcStatus: 'available', srcsetStatus: 'absent', insidePicture: false, complete: true, truncated: false,
}
const result = { images: [entry, { ...entry, alt: '', position: 2, truncated: true }], partial: false, skipped: 0 }
const frames = [{ frameId: 0, result }]
const execute = api.scripting.executeScript
const observer = { isCurrent: vi.fn(), verify: vi.fn() }
const render = vi.fn<(value: State) => void>()
const state = () => render.mock.lastCall![0]
const writeText = vi.fn()
let session: ReturnType<typeof imageSession>

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  observer.isCurrent.mockReturnValue(true)
  observer.verify.mockResolvedValue(true)
  execute.mockResolvedValue(frames)
  session = imageSession(observer, page, 4, render)
})
afterEach(() => vi.unstubAllGlobals())

it('only injects on request into the verified isolated main frame', async () => {
  expect(execute).not.toHaveBeenCalled()
  await session.extract()
  expect(execute).toHaveBeenCalledExactlyOnceWith({
    target: { tabId: 5, frameIds: [0] }, world: 'ISOLATED', func: extractImages, args: [page.url, limits],
  })
  expect(observer.verify).toHaveBeenCalledTimes(2)
  expect(observer.verify).toHaveBeenLastCalledWith(page, 4)
  expect(state().results?.unique).toBe(1)
  expect(api.tabs.create).not.toHaveBeenCalled()
  expect(writeText).not.toHaveBeenCalled()
})

it('handles denial, injection failure, wrong frames and page mismatch without exposing exceptions', async () => {
  observer.verify.mockResolvedValueOnce(false)
  await session.extract()
  expect(execute).not.toHaveBeenCalled()
  execute.mockRejectedValueOnce(new Error('sensitive')).mockResolvedValueOnce([{ frameId: 1, result }])
    .mockResolvedValueOnce([{ frameId: 0, result: null }])
  await session.extract()
  expect(state().message).toContain('toolbar')
  expect(state().message).not.toContain('sensitive')
  await session.extract()
  expect(state().failed).toBe(true)
  await session.extract()
  expect(state().message).toBe(changed)
  await session.extract()
  expect(state().results).toBeDefined()
})

it.each(['clear', 'switch', 'repeat'])('drops an obsolete response on %s', async reason => {
  const pending = Promise.withResolvers<typeof frames>()
  execute.mockReturnValueOnce(pending.promise)
  const request = session.extract()
  await Promise.resolve()
  expect(execute).toHaveBeenCalledOnce()
  if (reason === 'clear') session.clear()
  if (reason === 'switch') observer.isCurrent.mockReturnValue(false)
  if (reason === 'repeat') await session.extract()
  render.mockClear()
  pending.resolve(frames)
  await request
  expect(render).not.toHaveBeenCalled()
})

it('requires one revalidated snapshot URL to open and retains metadata after failure', async () => {
  await session.extract()
  const images = state().results!.images
  await session.act('Open', images)
  await session.act('Open', [{ ...images[0]! }])
  images[1]!.url = 'javascript:alert(1)'
  await session.act('Open', [images[1]!])
  expect(api.tabs.create).not.toHaveBeenCalled()
  api.tabs.create.mockRejectedValueOnce(new Error())
  await session.act('Open', [images[0]!])
  expect(state().failed).toBe(true)
  expect(state().results?.images).toBe(images)
  expect(api.tabs.create).toHaveBeenCalledExactlyOnceWith({ windowId: 3, active: false, url: entry.url })
})

it('recovers from clipboard errors and refuses stale copies after refresh', async () => {
  await session.extract()
  const images = state().results!.images
  writeText.mockRejectedValueOnce(new Error())
  await session.act('Copy', images)
  expect(state().message).toBe('Copy failed.')
  await session.act('Copy', images)
  expect(writeText).toHaveBeenCalledWith(entry.url + '\n' + entry.url)
  expect(state().message).toBe('Copied 2 URLs')
  await session.extract()
  await session.act('Copy', images)
  expect(writeText).toHaveBeenCalledTimes(2)
})

it('exports fixed columns with presence, truncation, missing dimensions and safe filenames', () => {
  const images = parseResults(result)!.images
  const rows = csv(images).split('\r\n')
  expect(rows.map(row => row.split(',').length)).toEqual([23, 23, 23])
  expect(rows[0]).toMatch(/,Srcset status,Original src status$/)
  expect(rows[1]).toMatch(/,"absent","available"$/)
  expect(rows[0]).toContain('Estimated format,Intrinsic width,Intrinsic height,Rendered width,Rendered height')
  expect(rows[1]).toContain('"JPEG","","","0","0","","Unknown","No","","","","Unavailable","No","","No"')
  expect(rows[2]).toContain('"Unknown","Yes","","","","Unavailable","No","","Yes"')
  expect(exportName('images', 'TXT', new Date('2026-12-28T14:30:00Z'))).toBe('aiob-images-20261228-143000.txt')
})

it('keeps unsafe frame values out of session state and error feedback', async () => {
  const srcset = 'a 1x, https://demo:fakepass@cdn.test/a 2x'
  execute.mockResolvedValueOnce([{ frameId: 0, result: {
    ...result, images: [{ ...entry, srcsetStatus: 'available', srcset }],
  } }])
  await session.extract()
  expect(state().failed).toBe(true)
  expect(JSON.stringify(render.mock.calls)).not.toMatch(/demo|fakepass/)
})

it('escapes multiline metadata and neutralizes formulas only for CSV', () => {
  const image = parseResults(result)!.images[0]!
  for (const prefix of ['=', '+', '-', '@', '\t', '\r', '\n', ' \u0000\u200B=']) {
    const danger = prefix + '漢,"x"\ny'
    const row = Object.freeze({ ...image, filename: danger, originalSrc: danger, alt: danger, title: danger, loading: danger, srcset: danger })
    expect(csv([row]).split("\"'" + prefix + '漢,""x""\ny"')).toHaveLength(6)
    expect(csv([row])).toMatch(/,"omitted","available"$/)
    expect(plain([row])).toBe(entry.url)
  }
  for (const prefix of ['=', '+', '-', '@', '\t', '\r', '\n', '  =']) {
    const safe = { ...image, srcsetStatus: 'available' as const, srcset: prefix + 'formula.jpg 1x, b.jpg 2x' }
    expect(csv([safe])).toContain("\"'" + safe.srcset + '"')
  }
})
