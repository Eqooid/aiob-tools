import { ArrowUpRight } from 'lucide-react'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { defaultPanelTool, panelTool, panelTools } from '@/core/sidepanel'
import { watchPanel } from '@/core/panel-navigation'
import { Brand } from '@/components/Brand'
import { ThemeSelector } from '@/components/shared/ThemeSelector'
import { ToolBoundary } from '@/components/shared/ToolBoundary'
import { Button } from '@/components/ui/button'
import { ToolSelector } from './ToolSelector'
import { openDashboard } from '../popup/navigation'

const components = new Map(panelTools.map(tool => [tool.id, lazy(tool.loadComponent)]))

export default function App() {
  const [dashboardError, setDashboardError] = useState(false)
  const [active, setActive] = useState(() => defaultPanelTool())
  const [open, setOpen] = useState(false)
  const watcher = useRef<ReturnType<typeof watchPanel>>(undefined)
  const Tool = active && components.get(active.id)

  useEffect(() => {
    const navigation = watchPanel(id => {
      setOpen(false)
      setActive(panelTool(id))
    })
    watcher.current = navigation
    return navigation.stop
  }, [])

  function select(id: string) {
    const tool = panelTool(id)
    if (!tool) return
    watcher.current?.manual()
    setActive(tool)
  }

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
      {active && <ToolSelector active={active} open={open} setOpen={setOpen} onSelect={select} />}
      <main className="flex-1 px-4 py-3">
        {Tool ? (
          <ToolBoundary key={active.id}>
            <Suspense fallback={<p role="status">Loading tool…</p>}>
              <Tool />
            </Suspense>
          </ToolBoundary>
        ) : <p role="status">No Side Panel tools are available.</p>}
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
