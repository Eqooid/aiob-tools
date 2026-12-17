import { ArrowUpRight } from 'lucide-react'
import { useRef, useState } from 'react'
import type { ToolQuickAction } from '@/core/registry/types'
import { Brand } from '@/components/Brand'
import { Button } from '@/components/ui/button'
import { openDashboard } from './navigation'
import { dashboardTools } from '@/core/dashboard'

export default function App() {
  const [feedback, setFeedback] = useState<{ message: string; error: boolean }>()
  const revision = useRef(0)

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
    <div className="w-[360px] bg-surface">
      <header className="border-b px-4 py-3">
        <Brand />
      </header>
      <main className="space-y-2 px-4 pt-2 pb-4">
        {dashboardTools.map(({ id, icon: Icon, name, description, quickAction }) => (
          <div key={id} className="-mx-2 flex items-center gap-1">
            <button
              className="flex flex-1 cursor-pointer items-center gap-3 rounded-md p-2 text-left hover:bg-background focus-visible:outline-2 focus-visible:outline-primary"
              onClick={() => handleOpen(id)}
            >
              <Icon size={20} aria-hidden="true" className="text-primary" />
              <span className="flex-1 font-medium">
                {name}
                <span className="block text-xs font-normal text-muted-foreground">{description}</span>
              </span>
              <ArrowUpRight size={16} aria-hidden="true" className="text-muted-foreground" />
            </button>
            {quickAction && (
              <Button
                variant="secondary"
                className="mr-2 size-8 px-0"
                aria-label={quickAction.label}
                title={quickAction.label}
                onClick={() => run(quickAction)}
              >
                <quickAction.icon size={16} aria-hidden="true" />
              </Button>
            )}
          </div>
        ))}
        <Button className="w-full" onClick={() => handleOpen()}>
          Open Dashboard
          <ArrowUpRight aria-hidden="true" size={16} />
        </Button>
        <p role="status" className="text-xs empty:sr-only">
          {feedback && <span className={feedback.error ? 'text-error' : 'text-success'}>{feedback.message}</span>}
        </p>
      </main>
    </div>
  )
}
