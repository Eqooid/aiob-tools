import { ArrowUpRight, Copy, RefreshCw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Brand } from '@/components/Brand'
import { ThemeSelector } from '@/components/shared/ThemeSelector'
import { Button } from '@/components/ui/button'
import { observeActiveTab, type PageState } from '@/core/active-tab'
import { openDashboard } from '../popup/navigation'

const messages = {
  loading: ['Loading page information…', ''],
  access: ['Page access required', 'Click the Aiob Tools toolbar icon on this tab, then refresh here. Some pages restrict access.'],
  unavailable: ['Page unavailable', 'Switch to an accessible HTTP or HTTPS page.'],
  error: ['Could not read the current tab.', 'Refresh to try again.'],
}

export default function App() {
  const [page, setPage] = useState<PageState>({ kind: 'loading' })
  const [dashboardError, setDashboardError] = useState(false)
  const observer = useRef<ReturnType<typeof observeActiveTab> | null>(null)

  useEffect(() => {
    const active = observeActiveTab(setPage)
    observer.current = active
    return () => active.stop()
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
      <main className="flex-1 px-4 py-3">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h1 className="text-base font-semibold">Current Page</h1>
          <Button variant="secondary" className="size-8 px-0" aria-label="Refresh page information"
            title="Refresh page information" onClick={() => observer.current?.refresh()}>
            <RefreshCw size={16} aria-hidden="true" />
          </Button>
        </div>
        {page.kind === 'ready' ? (
          <dl className="space-y-3 wrap-anywhere [&_dt]:text-xs [&_dt]:text-muted-foreground [&_dd]:mt-1">
            <div>
              <dt>Title</dt>
              <dd dir="auto" className="font-medium">{page.title ?? 'No title'}</dd>
            </div>
            <div>
              <dt>Hostname</dt>
              <dd className="font-mono text-[13px]">{page.hostname}</dd>
            </div>
            <div className="border-y py-3">
              <dt className="flex items-center justify-between">
                URL
                <Button variant="secondary" className="h-8 px-2 text-xs text-foreground"
                  onClick={() => observer.current?.copyUrl()}>
                  <Copy size={16} aria-hidden="true" />Copy URL
                </Button>
              </dt>
              <dd className="select-text font-mono text-[13px]">
                {page.url}
                <p role="status" className="mt-1 font-sans text-xs empty:sr-only">
                  {page.copied === true && <span className="text-success">URL copied.</span>}
                  {page.copied === false && <span className="text-error">Could not copy URL.</span>}
                </p>
              </dd>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><dt>Protocol</dt><dd>{page.protocol}</dd></div>
              <div><dt>Status</dt><dd>{page.status ?? 'Unknown'}</dd></div>
            </div>
          </dl>
        ) : (
          <div className="space-y-1" role={page.kind === 'loading' ? undefined : 'status'}>
            <p className="font-medium">{messages[page.kind][0]}</p>
            <p className="text-[13px] text-muted-foreground">{messages[page.kind][1]}</p>
          </div>
        )}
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
