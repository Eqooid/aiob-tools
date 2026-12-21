import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { observeActiveTab, type ReadyPage } from '../../../core/active-tab'
import { inspectDocument } from './inspect-document'
import { inspectionSession, type InspectionState, validSnapshot } from './page-inspector'
import { fields } from './types'
import { inspect, sentinel, tag } from './structure-fixture'

const api = vi.hoisted(() => {
  function event() {
    return { addListener: vi.fn(), removeListener: vi.fn(),
      emit(...args: unknown[]) { this.addListener.mock.calls[0]![0](...args) } }
  }
  return {
    windows: { getCurrent: vi.fn() },
    permissions: { onAdded: event(), onRemoved: event() },
    tabs: { query: vi.fn(), onActivated: event(), onUpdated: event(), onRemoved: event(),
      onReplaced: event(), onDetached: event() },
    scripting: { executeScript: vi.fn() },
  }
})
vi.mock('wxt/browser', () => ({ browser: api }))

const tab = { id: 7, windowId: 3, active: true, url: 'https://a.test/', status: 'complete' }
const result = {
  structure: inspect([tag('h1', {}, 'Heading')]).structure,
  overview: { title: '<b>🌍</b>', url: tab.url, charset: 'UTF-8', language: '', doctype: '' },
  metadata: {}, social: { openGraph: { images: [] }, twitter: {} }, truncated: false, omittedUrls: false,
}
vi.unstubAllGlobals()
const frames = [{ frameId: 0, documentId: 'doc', result }]
const execute = api.scripting.executeScript
const writeText = vi.fn()
const rendered = vi.fn<(state: InspectionState) => void>()
let observer: ReturnType<typeof observeActiveTab>
let session: ReturnType<typeof inspectionSession>
const settle = () => new Promise<void>(resolve => setTimeout(resolve, 0))

beforeEach(async () => {
  vi.resetAllMocks()
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  api.windows.getCurrent.mockResolvedValue({ id: 3 })
  api.tabs.query.mockResolvedValue([tab])
  execute.mockResolvedValue(frames)
  let page!: ReadyPage
  let epoch!: number
  observer = observeActiveTab((value, revision) => {
    if (value.kind === 'ready') { page = value; epoch = revision }
  })
  await settle()
  session = inspectionSession(observer, page, epoch, rendered)
})

afterEach(() => {
  observer.stop()
  vi.unstubAllGlobals()
})

it('runs only on demand, blocks duplicates and refreshes explicitly', async () => {
  await session.copy()
  await observer.refresh(true)
  expect(writeText).not.toHaveBeenCalled()
  expect(execute).not.toHaveBeenCalled()
  await Promise.all([session.inspect(), session.inspect()])
  expect(execute).toHaveBeenCalledExactlyOnceWith({
    target: { tabId: 7, frameIds: [0] }, world: 'ISOLATED', func: inspectDocument, args: [tab.url, fields],
  })
  expect(rendered).toHaveBeenLastCalledWith(expect.objectContaining({ snapshot: expect.objectContaining({
    overview: expect.objectContaining({ title: '<b>🌍</b>', hostname: 'a.test' }),
  }) }))
  api.tabs.onUpdated.emit(7, { title: 'Updated' }, tab)
  await observer.refresh(true)
  await session.copy()
  const json = writeText.mock.calls[0]![0]
  expect(json).toBe(JSON.stringify({
    ...result, overview: { ...result.overview, hostname: 'a.test', protocol: 'HTTPS', status: 'Complete' },
  }, null, 2))
  expect(rendered).toHaveBeenLastCalledWith(expect.objectContaining({ message: 'JSON copied.' }))
  writeText.mockRejectedValueOnce(Error('private'))
  await session.copy()
  expect(rendered).toHaveBeenLastCalledWith(expect.objectContaining({ message: 'Could not copy JSON.' }))
  await session.inspect()
  expect(execute).toHaveBeenCalledTimes(2)
})

it.each([
  [], [{ frameId: 1, result }], [{ frameId: 0, result: null }], [{ frameId: 0 }],
  [{ frameId: 0, result: { ...result, overview: { ...result.overview, url: 'https://b.test/' } } }],
  [{ frameId: 0, result: { ...result, metadata: { secret: 'private' } } }],
].map(value => ({ value })))('rejects incomplete or unrelated results %#', async ({ value }) => {
  execute.mockResolvedValueOnce(value)
  await session.inspect()
  expect(rendered).toHaveBeenLastCalledWith(expect.objectContaining({ failed: true }))
  await session.copy()
  expect(writeText).not.toHaveBeenCalled()
})

it.each(['onAdded', 'onRemoved'] as const)('invalidates pending inspections on tabs permission %s', async event => {
  let finish!: () => void
  execute.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve(frames) }))
  const pending = session.inspect()
  await settle()
  api.permissions[event].emit({ permissions: ['tabs'] })
  await settle()
  finish()
  await pending
  await session.copy()
  expect(execute).toHaveBeenCalledTimes(1)
  expect(rendered.mock.calls.some(([state]) => state.snapshot)).toBe(false)
  expect(writeText).not.toHaveBeenCalled()
})

it('hides scripting errors and provides recovery guidance', async () => {
  execute.mockRejectedValueOnce(Error('private'))
  await session.inspect()
  expect(rendered).toHaveBeenLastCalledWith(expect.objectContaining({ message: expect.stringContaining('toolbar') }))
  expect(JSON.stringify(rendered.mock.calls)).not.toContain('private')
})

it.each(['switch', 'close', 'reload', 'origin', 'spa', 'back', 'unmount', 'late error', 'replace', 'detach'])(
  'discards delayed responses after %s', async change => {
    const pending = Promise.withResolvers<unknown>()
    execute.mockReturnValueOnce(pending.promise)
    const work = session.inspect()
    await settle()
    expect(execute).toHaveBeenCalledOnce()
    const { onActivated, onRemoved, onUpdated, onReplaced, onDetached } = api.tabs
    switch (change) {
      case 'unmount': observer.stop(); break
      case 'switch': onActivated.emit({ tabId: 9, windowId: 3 }); break
      case 'close': onRemoved.emit(7, { windowId: 3 }); break
      case 'replace': onReplaced.emit(9, 7); break
      case 'detach': onDetached.emit(7, { oldWindowId: 3 }); break
      case 'reload': onUpdated.emit(7, { status: 'loading' }, tab); break
      case 'origin': onUpdated.emit(7, { url: 'https://b.test/' }, tab); break
      default:
        onUpdated.emit(7, { url: tab.url + 'new' }, tab)
        if (change === 'back') onUpdated.emit(7, { url: tab.url }, tab)
    }
    await settle()
    if (change === 'late error') pending.reject(Error('private'))
    else pending.resolve(frames)
    await work
    expect(rendered).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ busy: 'inspect' }))
  },
)

it('checks authorization before injection and before copying', async () => {
  api.tabs.query.mockResolvedValue([{ ...tab, url: undefined }])
  await session.inspect()
  expect(execute).not.toHaveBeenCalled()
})

it('rejects a stale copy before the activation event arrives', async () => {
  await session.inspect()
  api.tabs.query.mockResolvedValue([{ ...tab, id: 9 }])
  await session.copy()
  expect(writeText).not.toHaveBeenCalled()
})

it('drops clipboard feedback after navigation', async () => {
  await session.inspect()
  const pending = Promise.withResolvers<void>()
  writeText.mockReturnValueOnce(pending.promise)
  const work = session.copy()
  await settle()
  api.tabs.onUpdated.emit(7, { status: 'loading' }, tab)
  pending.resolve()
  await work
  expect(rendered).toHaveBeenLastCalledWith(expect.objectContaining({ busy: 'copy' }))
})

it('copies aggregate structure without private declarations or control text', async () => {
  const snapshot = inspect([
    tag('h1', {}, 'Public', tag('textarea', {}, sentinel), tag('span', { contenteditable: '' }, sentinel)),
    tag('form', { action: sentinel }, tag('input', { type: 'hidden', value: sentinel })),
    tag('iframe', { srcdoc: sentinel, src: sentinel, title: sentinel }),
    tag('img', { src: sentinel, alt: sentinel }), tag('a', { href: sentinel }),
  ])
  execute.mockResolvedValueOnce([{ frameId: 0, result: snapshot }])
  await session.inspect()
  await session.copy()
  const json = writeText.mock.calls[0]![0]
  expect(JSON.parse(json).structure).toEqual(snapshot.structure)
  expect(json).not.toContain(sentinel)
  expect(json).toContain('Public')
})

it('excludes padded password and hidden values from the snapshot and copied JSON', async () => {
  const snapshot = inspect([tag('form', { method: ' post ' },
    tag('input', { type: ' password ', value: sentinel + '_PASSWORD' }),
    tag('input', { type: 'hidden', value: sentinel + '_TOKEN' }),
  )])
  expect(JSON.stringify(snapshot)).not.toContain(sentinel)
  execute.mockResolvedValueOnce([{ frameId: 0, result: snapshot }])
  await session.inspect()
  await session.copy()
  const json = writeText.mock.calls[0]![0]
  expect(json).not.toContain(sentinel)
  expect(JSON.parse(json).structure.forms).toMatchObject({ get: 1, inputs: 2, passwordInputs: 0 })
})

it('rejects snapshots missing structure and unexpected top-level data', () => {
  const { structure, ...old } = result
  expect(validSnapshot(old, tab.url)).toBe(false)
  expect(validSnapshot({ ...result, private: sentinel }, tab.url)).toBe(false)
  expect(validSnapshot({ ...result, structure: { ...structure, private: sentinel } }, tab.url)).toBe(false)
})

it('rejects oversized formatted snapshots even with individually valid headings', () => {
  const snapshot = inspect(Array.from({ length: 200 }, () => tag('h1', {}, 'OK')))
  expect(validSnapshot(snapshot, tab.url)).toBe(true)
  for (const entry of snapshot.structure.headings.outline) entry.text = '\u0001'.repeat(256)
  expect(validSnapshot(snapshot, tab.url)).toBe(false)
})

it.each([{ icon: 'javascript:alert(1)' }, { author: {} }, { description: 'a'.repeat(4097) }])(
  'rejects malformed metadata %#', metadata => {
    expect(validSnapshot({ ...result, metadata }, tab.url)).toBe(false)
  },
)
