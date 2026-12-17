import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resolveTheme, startTheme, themePreference } from './theme'

const storage = vi.hoisted(() => ({ getItem: vi.fn(), setItem: vi.fn(), watch: vi.fn() }))
vi.mock('wxt/utils/storage', () => ({ storage }))

it.each([
  ['system', false, 'light'], ['system', true, 'dark'],
  ['light', false, 'light'], ['light', true, 'light'],
  ['dark', false, 'dark'], ['dark', true, 'dark'],
] as const)('resolves %s with system dark %s', (value, dark, expected) => {
  expect(resolveTheme(value, dark)).toBe(expected)
})

it.each(['light', 'dark', 'system'])('accepts %s', value => {
  expect(themePreference(value)).toBe(value)
})

it.each([null, undefined, 1, 'DARK', 'auto', {}, ['light']])('defaults %j to System', value => {
  expect(themePreference(value)).toBe('system')
})

describe('document theme', () => {
  const media = Object.assign(new EventTarget(), { matches: false })
  const unwatch = vi.fn()
  let change: (value: unknown) => void
  let root: HTMLElement
  let theme: ReturnType<typeof startTheme>

  beforeEach(() => {
    vi.resetAllMocks()
    root = { dataset: {} } as HTMLElement
    media.matches = false
    vi.stubGlobal('window', { matchMedia: () => media })
    storage.watch.mockImplementation((_, listener) => {
      change = listener
      return unwatch
    })
    storage.getItem.mockResolvedValue('dark')
  })

  afterEach(() => {
    theme.stop()
    vi.unstubAllGlobals()
  })

  it('loads once, observes external changes and removal without writing', async () => {
    theme = startTheme(root)
    await theme.ready
    expect(storage.getItem).toHaveBeenCalledExactlyOnceWith('local:themePreference')
    expect(root.dataset.theme).toBe('dark')
    change('light')
    expect(theme.getSnapshot().preference).toBe('light')
    change(null)
    expect(theme.getSnapshot().preference).toBe('system')
    expect(storage.setItem).not.toHaveBeenCalled()
  })

  it('ignores a stale initial read after a storage event', async () => {
    theme = startTheme(root)
    change('light')
    await theme.ready
    expect(root.dataset.theme).toBe('light')
  })

  it('recovers from a read failure without saving the fallback', async () => {
    storage.getItem.mockRejectedValueOnce(new Error())
    theme = startTheme(root)
    await theme.ready
    expect(theme.getSnapshot().error).toMatch(/load/)
    expect(theme.getSnapshot().preference).toBe('system')
    expect(storage.setItem).not.toHaveBeenCalled()
    change('dark')
    expect(theme.getSnapshot().error).toBeUndefined()
    expect(root.dataset.theme).toBe('dark')
  })

  it('retains confirmed state on failure and allows retry', async () => {
    theme = startTheme(root)
    await theme.ready
    storage.setItem.mockRejectedValueOnce(new Error())
    await theme.select('light')
    expect(theme.getSnapshot().error).toMatch(/save/)
    expect(root.dataset.theme).toBe('dark')
    await theme.select('light')
    expect(theme.getSnapshot().error).toBeUndefined()
    expect(root.dataset.theme).toBe('light')
  })

  it('restores a delayed saved preference if an early selection fails', async () => {
    let finish!: (value: string) => void
    storage.getItem.mockReturnValueOnce(new Promise<string>(resolve => { finish = resolve }))
    storage.setItem.mockRejectedValueOnce(new Error())
    theme = startTheme(root)
    await theme.select('light')
    finish('dark')
    await theme.ready
    expect(theme.getSnapshot().error).toMatch(/save/)
    expect(root.dataset.theme).toBe('dark')
  })

  it('serializes rapid changes, skipping redundant selections', async () => {
    theme = startTheme(root)
    await theme.ready
    await Promise.all([theme.select('dark'), theme.select('light'), theme.select('light'), theme.select('system')])
    expect(storage.setItem.mock.calls).toEqual([
      ['local:themePreference', 'light'], ['local:themePreference', 'system'],
    ])
    expect(theme.getSnapshot().preference).toBe('system')
  })

  it('does not replace a newer notification with a late write result', async () => {
    theme = startTheme(root)
    await theme.ready
    storage.setItem.mockImplementationOnce(async () => {
      change('light')
      change('system')
    })
    await theme.select('light')
    expect(theme.getSnapshot().preference).toBe('system')
  })

  it.each(['light', 'dark'] as const)('keeps %s until System is selected', async value => {
    theme = startTheme(root)
    await theme.ready
    change(value)
    media.matches = value === 'light'
    media.dispatchEvent(new Event('change'))
    expect(root.dataset.theme).toBe(value)
    await theme.select('system')
    expect(root.dataset.theme).not.toBe(value)
    media.matches = !media.matches
    media.dispatchEvent(new Event('change'))
    expect(root.dataset.theme).toBe(value)
    expect(storage.setItem).toHaveBeenCalledTimes(1)
  })

  it('uses light when media queries are unavailable', async () => {
    vi.stubGlobal('window', {})
    storage.getItem.mockResolvedValueOnce(null)
    theme = startTheme(root)
    await theme.ready
    expect(root.dataset.theme).toBe('light')
  })

  it('cleans up observers and ignores an outstanding read on shutdown', async () => {
    const remove = vi.spyOn(media, 'removeEventListener')
    theme = startTheme(root)
    const listener = vi.fn()
    const unsubscribe = theme.subscribe(listener)
    unsubscribe()
    theme.stop()
    await theme.ready
    expect(remove).toHaveBeenCalledWith('change', expect.any(Function))
    remove.mockRestore()
    expect(unwatch).toHaveBeenCalledOnce()
    expect(listener).not.toHaveBeenCalled()
    expect(root.dataset.theme).toBe('light')
  })
})
