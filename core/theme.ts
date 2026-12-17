import { storage } from 'wxt/utils/storage'

export type ThemePreference = 'system' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

const key = 'local:themePreference'

export function themePreference(value: unknown): ThemePreference {
  return value === 'light' || value === 'dark' ? value : 'system'
}

export function resolveTheme(preference: ThemePreference, dark: boolean): ResolvedTheme {
  return preference === 'system' ? (dark ? 'dark' : 'light') : preference
}

export function startTheme(root: HTMLElement) {
  const media = window.matchMedia?.('(prefers-color-scheme: dark)')
  let preference: ThemePreference = 'system'
  let error: string | undefined
  let initial = true
  let revision = 0
  let stopped = false
  let notify = () => {}
  let snapshot = current()

  function current() {
    return { preference, resolved: resolveTheme(preference, media?.matches ?? false), error }
  }

  function apply() {
    if (stopped) return
    snapshot = current()
    root.dataset.theme = snapshot.resolved
    notify()
  }

  function accept(value: unknown) {
    initial = false
    preference = themePreference(value)
    error = undefined
    apply()
  }

  function systemChanged() {
    if (preference === 'system') apply()
  }

  apply()
  media?.addEventListener('change', systemChanged)
  const unwatch = storage.watch<unknown>(key, value => {
    revision++
    accept(value)
  })
  const ready = storage.getItem<unknown>(key).then(
    value => {
      if (!initial) return
      initial = false
      preference = themePreference(value)
      apply()
    },
    () => {
      if (!initial) return
      initial = false
      error = 'Could not load theme preference.'
      apply()
    },
  )

  // Serialize selections. Keep showing the confirmed preference during writes.
  let writes = Promise.resolve()
  function select(next: ThemePreference) {
    writes = writes.then(async () => {
      if (!initial && !error && preference === next) return
      const before = revision
      try {
        await storage.setItem(key, next)
        // A newer storage notification takes priority over a late acknowledgement.
        if (before === revision) accept(next)
      } catch {
        error = 'Could not save theme preference.'
        apply()
      }
    })
    return writes
  }

  return {
    ready,
    select,
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      notify = listener
      return () => { notify = () => {} }
    },
    stop() {
      stopped = true
      unwatch()
      media?.removeEventListener('change', systemChanged)
    },
  }
}
