import { beforeEach, expect, it, vi } from 'vitest'
import { openDashboard } from './navigation'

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

it('reports URL resolution errors to the popup without opening a tab', async () => {
  getURL.mockImplementation(() => { throw new Error('Invalid context') })
  await expect(openDashboard()).rejects.toThrow('Invalid context')
  expect(create).not.toHaveBeenCalled()
})

it('propagates a rejected tab creation to the popup', async () => {
  create.mockRejectedValue(new Error('Tab unavailable'))
  await expect(openDashboard()).rejects.toThrow('Tab unavailable')
})
