import { ArrowUpRight } from 'lucide-react'
import { useState } from 'react'
import { Brand } from '@/components/Brand'
import { Button } from '@/components/ui/button'
import { openDashboard } from './navigation'
import { dashboardTools } from '@/core/dashboard'

export default function App() {
  const [failed, setFailed] = useState(false)

  async function handleOpen(id?: string) {
    setFailed(false)
    try {
      await openDashboard(id)
    } catch {
      setFailed(true)
    }
  }

  return (
    <div className="w-[360px] bg-surface">
      <header className="border-b px-4 py-3">
        <Brand />
      </header>
      <main className="space-y-2 px-4 pt-2 pb-4">
        {dashboardTools.map(tool => (
          <button
            key={tool.id}
            className="-mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center gap-3 rounded-md p-2 text-left hover:bg-background focus-visible:outline-2 focus-visible:outline-primary"
            onClick={() => handleOpen(tool.id)}
          >
            <tool.icon size={20} aria-hidden="true" className="text-primary" />
            <span className="flex-1 font-medium">
              {tool.name}
              <span className="block text-xs font-normal text-muted-foreground">{tool.description}</span>
            </span>
            <ArrowUpRight size={16} aria-hidden="true" className="text-muted-foreground" />
          </button>
        ))}
        <Button className="w-full" onClick={() => handleOpen()}>
          Open Dashboard
          <ArrowUpRight aria-hidden="true" size={16} />
        </Button>
        {failed && <p role="alert">Couldn’t open the dashboard. Please try again.</p>}
      </main>
    </div>
  )
}
