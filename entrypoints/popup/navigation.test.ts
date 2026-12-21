import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { openDashboard } from './navigation'
import { resolveTool } from '../../core/dashboard'

afterEach(() => vi.unstubAllGlobals())

const { getURL, create } = vi.hoisted(() => ({ getURL: vi.fn(), create: vi.fn() }))

vi.mock('wxt/browser', () => ({
  browser: { runtime: { getURL }, tabs: { create } },
}))

beforeEach(() => {
  vi.resetAllMocks()
  getURL.mockReturnValue('resolved-dashboard-url')
})

it('opens the packaged dashboard in one new tab', async () => {
  await openDashboard()
  expect(getURL).toHaveBeenCalledExactlyOnceWith('/dashboard.html')
  expect(create).toHaveBeenCalledExactlyOnceWith({ url: 'resolved-dashboard-url' })
})

it('opens Tab Manager without requesting access from the popup', async () => {
  await openDashboard('tab-manager')
  expect(create).toHaveBeenCalledExactlyOnceWith({ url: 'resolved-dashboard-url#tool/tab-manager' })
})

it('opens Text Diff in the dashboard from the popup', async () => {
  await openDashboard('text-diff')
  expect(create).toHaveBeenCalledExactlyOnceWith({ url: 'resolved-dashboard-url#tool/text-diff' })
})

it('opens the UUID dashboard route independently of its quick action', async () => {
  await openDashboard('uuid-generator')
  expect(create).toHaveBeenCalledExactlyOnceWith({ url: 'resolved-dashboard-url#tool/uuid-generator' })
})

it('waits for activation and writes exactly one native UUID per quick action without navigation', async () => {
  const value = '919108f7-52d1-4320-9bac-f847db4148a8'
  const randomUUID = vi.fn(() => value)
  const writeText = vi.fn()
  vi.stubGlobal('crypto', { randomUUID })
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  vi.resetModules()
  const { dashboardTools } = await import('../../core/dashboard')
  const action = dashboardTools.find(tool => tool.id === 'uuid-generator')?.quickAction
  expect(randomUUID).not.toHaveBeenCalled()
  expect(writeText).not.toHaveBeenCalled()
  const result = action?.execute()
  expect(writeText).toHaveBeenCalledExactlyOnceWith(value)
  expect(randomUUID).toHaveBeenCalledTimes(1)
  expect(await result).toEqual({ error: false, message: 'UUID copied.' })
  expect(create).not.toHaveBeenCalled()
})

it('reports clipboard denial and never writes after a crypto failure', async () => {
  const writeText = vi.fn().mockRejectedValue(new Error('Denied'))
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  vi.stubGlobal('crypto', { randomUUID: () => '919108f7-52d1-4320-9bac-f847db4148a8' })
  const action = resolveTool('#tool/uuid-generator')?.quickAction
  expect(await action?.execute()).toMatchObject({ error: true, message: expect.stringContaining('manually') })
  vi.stubGlobal('crypto', undefined)
  expect(await action?.execute()).toEqual({ error: true, message: 'Secure UUID generation unavailable.' })
  expect(writeText).toHaveBeenCalledTimes(1)
  expect(create).not.toHaveBeenCalled()
})

it('reports URL resolution errors to the popup without opening a tab', async () => {
  getURL.mockImplementation(() => { throw new Error('Invalid context') })
  await expect(openDashboard()).rejects.toThrow('Invalid context')
  expect(create).not.toHaveBeenCalled()
})

it('propagates a rejected tab creation to the popup', async () => {
  create.mockRejectedValue(new Error('Tab unavailable'))
  await expect(openDashboard()).rejects.toThrow('Tab unavailable')
})

it('opens a registered tool on the packaged dashboard', async () => {
  await openDashboard('json-formatter')
  expect(getURL).toHaveBeenCalledExactlyOnceWith('/dashboard.html')
  expect(create).toHaveBeenCalledExactlyOnceWith({ url: 'resolved-dashboard-url#tool/json-formatter' })
})

it.each(['', 'unknown', '../popup.html', 'https://example.org', '%ZZ'])('rejects ID %j', async id => {
  await expect(openDashboard(id)).rejects.toThrow('Unknown dashboard tool')
  expect(create).not.toHaveBeenCalled()
})

it('resolves encoded dashboard IDs', () => {
  expect(resolveTool('#tool/json%2Dformatter')?.id).toBe('json-formatter')
})

it.each(['#tool/%ZZ', '#tool/', '#tool/unknown', '#other/json-formatter', '#tool/json-formatter/'])(
  'does not resolve invalid hash %s',
  hash => expect(resolveTool(hash)).toBeUndefined(),
)
