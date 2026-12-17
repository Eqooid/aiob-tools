import { ChevronRight } from 'lucide-react'
import { Component, lazy, Suspense, useSyncExternalStore, type ReactNode } from 'react'
import { Brand } from '@/components/Brand'
import { Button } from '@/components/ui/button'
import { dashboardTools, resolveTool, toolHash } from '@/core/dashboard'
import { CommandPalette } from './CommandPalette'

const components = new Map(dashboardTools.map(tool => [tool.id, lazy(tool.loadComponent)]))

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

class ToolBoundary extends Component<{ children: ReactNode }> {
  override state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  override render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="space-y-3 p-6">
        <p role="alert">Couldn’t load this tool.</p>
        <Button onClick={() => location.reload()}>Reload page</Button>
      </div>
    )
  }
}

function Catalog() {
  return (
    <nav className="mx-auto max-w-3xl px-4 py-6" aria-label="Dashboard tools">
      <h1 className="mb-3 text-lg font-semibold">Tools</h1>
      {dashboardTools.map(tool => (
        <a
          key={tool.id}
          href={toolHash(tool.id)}
          className="flex items-center gap-3 border-b px-2 py-3 first-of-type:border-t hover:bg-surface focus-visible:outline-2 focus-visible:outline-primary"
        >
          <tool.icon size={20} className="text-primary" aria-hidden="true" />
          <span className="min-w-0 flex-1 font-medium wrap-anywhere">
            {tool.name}
            <span className="block text-[13px] font-normal text-muted-foreground">{tool.description}</span>
          </span>
          <ChevronRight size={16} aria-hidden="true" />
        </a>
      ))}
    </nav>
  )
}

export default function App() {
  const hash = useSyncExternalStore(subscribe, () => location.hash)
  const tool = resolveTool(hash)
  const Tool = tool && components.get(tool.id)

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex flex-wrap items-center gap-2 border-b bg-surface px-4 py-2 sm:px-6">
        <Brand />
        <span className="ml-2 border-l pl-4 text-muted-foreground">
          {hash ? <a href="#" className="hover:underline focus-visible:outline-primary">All tools</a> : 'Dashboard'}
        </span>
        {tool && (
          <>
            <ChevronRight size={16} className="hidden text-muted-foreground min-[520px]:block" aria-hidden="true" />
            <h1 className="text-base font-semibold wrap-anywhere max-[520px]:order-last max-[520px]:w-full">{tool.name}</h1>
          </>
        )}
        <CommandPalette />
      </header>
      {!hash ? (
        <main><Catalog /></main>
      ) : Tool ? (
        <main className="flex flex-1 flex-col">
          <ToolBoundary key={tool.id}>
            <Suspense fallback={<p role="status" className="p-6">Loading tool…</p>}>
              <Tool />
            </Suspense>
          </ToolBoundary>
        </main>
      ) : (
        <main className="space-y-3 p-6">
          <h1 className="text-base font-semibold">Tool unavailable</h1>
          <a href="#" className="text-primary underline">Return to tools</a>
        </main>
      )}
    </div>
  )
}
