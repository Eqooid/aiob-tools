import { ArrowUpRight } from 'lucide-react'
import { useRef, useState } from 'react'
import type { ToolQuickAction } from '@/core/registry/types'
import { ThemeSelector } from '@/components/shared/ThemeSelector'
import { Brand } from '@/components/Brand'
import { Button } from '@/components/ui/button'
import { openDashboard } from './navigation'
import { ToolSearch, type ToolSearchHandle } from '@/components/shared/ToolSearch'
import { FavoriteError } from '@/components/shared/FavoriteButton'
import { useFavorites } from '@/hooks/useFavorites'

export default function App() {
  const favorites = useFavorites()
  const [feedback, setFeedback] = useState<{ message: string; error: boolean }>()
  const revision = useRef(0)
  const search = useRef<ToolSearchHandle>(null)

  async function run(action: ToolQuickAction) {
    const current = ++revision.current
    setFeedback(undefined)
    try {
      const result = await action.execute()
      if (current === revision.current) setFeedback(result)
    } catch {
      if (current === revision.current) setFeedback({ error: true, message: 'Quick action failed.' })
    }
  }

  async function handleOpen(id?: string) {
    const current = ++revision.current
    setFeedback(undefined)
    try {
      await openDashboard(id)
    } catch {
      if (current === revision.current) {
        setFeedback({ error: true, message: 'Couldn’t open the dashboard. Please try again.' })
      }
    }
  }

  return (
    <div className="w-[360px] bg-surface" onKeyDown={event => search.current?.handleEscape(event)}>
      <header className="flex flex-wrap items-center justify-between border-b px-4 py-2">
        <Brand />
        <ThemeSelector />
      </header>
      <main className="flex flex-col gap-2 px-4 pt-3 pb-4">
        <ToolSearch
          ref={search}
          favorites={favorites}
          onOpen={handleOpen}
          onQuickAction={run}
          onQueryChange={() => {
            revision.current++
            setFeedback(undefined)
          }}
        />
        <FavoriteError favorites={favorites} />
        <p role="status" className="text-xs empty:sr-only">
          {feedback && <span className={feedback.error ? 'text-error' : 'text-success'}>{feedback.message}</span>}
        </p>
        <Button className="w-full" onClick={() => handleOpen()}>
          Open Dashboard
          <ArrowUpRight aria-hidden="true" size={16} />
        </Button>
      </main>
    </div>
  )
}
