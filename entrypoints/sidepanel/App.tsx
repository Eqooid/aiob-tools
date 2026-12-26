import { ArrowUpRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { browser } from 'wxt/browser'
import LinkExtractor from '@/tools/content/link-extractor/LinkExtractor'
import { Brand } from '@/components/Brand'
import { ThemeSelector } from '@/components/shared/ThemeSelector'
import { Button } from '@/components/ui/button'
import PageInspector from '@/tools/inspector/page-inspector/PageInspector'
import { openDashboard } from '../popup/navigation'

export default function App() {
  const [dashboardError, setDashboardError] = useState(false)
  const [tool, setTool] = useState('Page Inspector')

  useEffect(() => {
    let stopped = false
    let key = ''
    function receive(value: unknown) {
      if (stopped || typeof value !== 'number') return
      if (Date.now() - value < 5000) setTool('Link Extractor')
      void browser.storage.session.remove(key).catch(() => {})
    }
    function changed(changes: Record<string, { newValue?: unknown }>) {
      receive(changes[key]?.newValue)
    }
    void browser.windows.getCurrent().then(async win => {
      if (stopped || win.id == null) return
      key = 'openLinks:' + win.id
      browser.storage.session.onChanged.addListener(changed)
      receive((await browser.storage.session.get(key))[key])
    }).catch(() => {}) // The panel switcher also works without popup routing.
    return () => {
      stopped = true
      browser.storage.session?.onChanged.removeListener(changed)
    }
  }, [])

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
      <nav aria-label="Side Panel tools" className="flex gap-4 border-b bg-surface px-4 text-[13px]">
        {['Page Inspector', 'Link Extractor'].map(name => (
          <button key={name} aria-pressed={tool === name} onClick={() => setTool(name)}
            className="border-b-2 border-transparent py-2 font-medium text-muted-foreground focus-visible:outline-2 focus-visible:outline-primary aria-pressed:border-primary aria-pressed:text-primary">
            {name}
          </button>
        ))}
      </nav>
      <main className="flex-1 px-4 py-3">
        {tool === 'Link Extractor' ? <LinkExtractor /> : <PageInspector />}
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
