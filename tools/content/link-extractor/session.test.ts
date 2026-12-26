import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ReadyPage } from '@/core/active-tab'
import { extractLinks, limits } from './extract-links'
import { changed, linkSession, type Session, type State } from './session'

const api = vi.hoisted(() => ({ scripting: { executeScript: vi.fn() }, tabs: { create: vi.fn() } }))
vi.mock('wxt/browser', () => ({ browser: api }))

const page: ReadyPage = { kind: 'ready', tabId: 3, windowId: 7, url: 'https://example.test/', hostname: 'example.test', protocol: 'HTTPS' }
const execute = api.scripting.executeScript
const observer = { verify: vi.fn(), isCurrent: vi.fn() }
const writeText = vi.fn()
const render = vi.fn<(state: State) => void>()
const entry = { position: 1, text: 'A', originalHref: '/', url: page.url, rel: null, target: null, download: null, truncated: false }
const snapshot = { skipped: 0, partial: false, links: [entry, { ...entry, position: 2, originalHref: 'tel:123', url: 'tel:123' }] }
const frame = { frameId: 0, documentId: 'test', result: snapshot }
const state = () => render.mock.lastCall![0]
let session: Session

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  observer.isCurrent.mockReturnValue(true)
  observer.verify.mockResolvedValue(true)
  execute.mockResolvedValue([frame])
  session = linkSession(observer, page, 2, render)
})
afterEach(() => vi.unstubAllGlobals())

it('requires explicit extraction and verifies the active source before and after isolated injection', async () => {
  expect(execute).not.toHaveBeenCalled()
  await session.extract()
  expect(execute).toHaveBeenCalledExactlyOnceWith({
    target: { tabId: 3, frameIds: [0] }, world: 'ISOLATED', func: extractLinks, args: [page.url, limits],
  })
  expect(observer.verify).toHaveBeenCalledTimes(2)
  expect(observer.verify).toHaveBeenLastCalledWith(page, 2)
  expect(state().results?.links).toHaveLength(2)
})

it('stops when the observer loses the tab before dispatch', async () => {
  observer.verify.mockResolvedValue(false)
  await session.extract()
  expect(execute).not.toHaveBeenCalled()
})

it.each(['navigation', 'clear', 'refresh'])('discards a pending result after %s', async event => {
  const pending = Promise.withResolvers<unknown>()
  execute.mockReturnValueOnce(pending.promise)
  const old = session.extract()
  await vi.waitFor(() => expect(execute).toHaveBeenCalledOnce())
  if (event === 'navigation') observer.isCurrent.mockReturnValue(false)
  if (event === 'clear') session.clear()
  if (event === 'refresh') await session.extract()
  const count = render.mock.calls.length
  pending.resolve([{ frameId: 0, result: null }])
  await old
  expect(render).toHaveBeenCalledTimes(count)
  if (event === 'refresh') expect(state().results).toBeDefined()
  else expect(state().results).toBeUndefined()
})

it('removes previous results on refresh and hides browser exceptions', async () => {
  await session.extract()
  execute.mockRejectedValueOnce(Error('private URL'))
  const request = session.extract()
  expect(state()).toEqual({ busy: true })
  await request
  expect(state().message).toContain('toolbar icon')
  expect(JSON.stringify(state())).not.toContain('private')
  expect(state().results).toBeUndefined()
})

it('reports document mismatch and rejects unexpected frames', async () => {
  execute.mockResolvedValueOnce([{ frameId: 0, result: null }])
  await session.extract()
  expect(state()).toEqual({ failed: true, message: changed })
  for (const frames of [[], [frame, frame], [{ ...frame, frameId: 1 }]]) {
    execute.mockResolvedValueOnce(frames)
    await session.extract()
    expect(state().failed).toBe(true)
    expect(state().results).toBeUndefined()
  }
})

it('copies only current rows and reports clipboard failures', async () => {
  await session.extract()
  const links = state().results!.links
  await session.act('Copy', [])
  await session.act('Copy', [{ ...links[0]! }])
  expect(writeText).not.toHaveBeenCalled()
  await session.act('Copy', [links[0]!])
  expect(writeText).toHaveBeenCalledExactlyOnceWith(page.url)
  await session.act('Copy', links)
  expect(writeText).toHaveBeenLastCalledWith(page.url + '\ntel:123')
  writeText.mockRejectedValueOnce(Error())
  await session.act('Copy', links)
  expect(state().message).toBe('Copy failed.')
  session.clear()
  await session.act('Copy', links)
  expect(writeText).toHaveBeenCalledTimes(3)
})

it('cancels pending copy when selection changes and invalidates actions on tab loss', async () => {
  await session.extract()
  const links = state().results!.links
  const copy = session.act('Copy', links)
  session.resetAction()
  await copy
  observer.verify.mockResolvedValue(false)
  await session.act('Open', [links[0]!])
  await session.act('Copy', links)
  expect(writeText).not.toHaveBeenCalled()
  expect(api.tabs.create).not.toHaveBeenCalled()
})

it('only opens one revalidated web URL in a background tab', async () => {
  await session.extract()
  const links = state().results!.links
  await session.act('Open', links)
  await session.act('Open', [links[1]!])
  expect(api.tabs.create).not.toHaveBeenCalled()
  await session.act('Open', [links[0]!])
  expect(api.tabs.create).toHaveBeenCalledExactlyOnceWith({ windowId: 7, url: page.url, active: false })
  api.tabs.create.mockRejectedValueOnce(Error())
  await session.act('Open', [links[0]!])
  expect(state().message).toBe('Could not open this link.')
  links[0]!.url = 'https://user:pass@example.test/'
  await session.act('Open', [links[0]!])
  expect(api.tabs.create).toHaveBeenCalledTimes(2)
  await session.act('Copy', links)
  expect(writeText).not.toHaveBeenCalled()
})
