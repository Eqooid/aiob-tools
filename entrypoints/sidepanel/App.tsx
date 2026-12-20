import { ArrowUpRight } from 'lucide-react'
import { useState } from 'react'
import { Brand } from '@/components/Brand'
import { ThemeSelector } from '@/components/shared/ThemeSelector'
import { Button } from '@/components/ui/button'
import PageInspector from '@/tools/inspector/page-inspector/PageInspector'
import { openDashboard } from '../popup/navigation'

export default function App() {
  const [dashboardError, setDashboardError] = useState(false)

  async function launchDashboard() {
    setDashboardError(false)
    try {
      await openDashboard()
    } catch {
      setDashboardError(true)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex flex-wrap items-center justify-between border-b bg-surface px-4 py-2">
        <Brand />
        <ThemeSelector />
      </header>
      <main className="flex-1 px-4 py-3">
        <PageInspector />
      </main>
      <footer className="border-t bg-surface px-4 py-3">
        {dashboardError && <p role="alert" className="mb-2 text-xs text-error">Could not open the dashboard.</p>}
        <Button variant="secondary" className="w-full" onClick={launchDashboard}>
          Open Dashboard <ArrowUpRight size={16} aria-hidden="true" />
        </Button>
      </footer>
    </div>
  )
}
