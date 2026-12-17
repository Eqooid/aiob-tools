import { useEffect, useState } from 'react'
import { toggleFavorite, watchFavorites } from '../core/favorites'

export function useFavorites() {
  const [ids, setIds] = useState<string[]>()
  const [error, setError] = useState<string>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    function failed() {
      setError('Could not load favorites.')
    }
    try {
      return watchFavorites(value => {
        setIds(value)
        setError(undefined)
      }, failed)
    } catch {
      failed()
    }
  }, [attempt])

  async function toggle(id: string) {
    // Only display confirmed storage changes, including writes from this page.
    try {
      return await toggleFavorite(id)
    } catch {
      setError('Could not update favorites.')
    }
  }

  function retry() {
    setError(undefined)
    setAttempt(value => value + 1)
  }

  return { ids, toggle, error, retry }
}

export type Favorites = ReturnType<typeof useFavorites>
