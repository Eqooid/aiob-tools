import { ArrowUpRight } from 'lucide-react'
import { useState } from 'react'
import { Brand } from '@/components/Brand'
import { Button } from '@/components/ui/button'
import { openDashboard } from './navigation'

export default function App() {
  const [failed, setFailed] = useState(false)

  async function handleOpen() {
    setFailed(false)
    try {
      await openDashboard()
    } catch {
      setFailed(true)
    }
  }

  return (
    <div className="w-[360px] bg-surface">
      <header className="border-b px-4 py-3">
        <Brand />
      </header>
      <main className="space-y-4 p-4">
        <p className="text-muted-foreground">No tools available yet.</p>
        <Button className="w-full" onClick={handleOpen}>
          Open Dashboard
          <ArrowUpRight aria-hidden="true" size={16} />
        </Button>
        {failed && <p role="alert">Couldn’t open the dashboard. Please try again.</p>}
      </main>
    </div>
  )
}
