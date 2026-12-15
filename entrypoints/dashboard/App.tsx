import { Toolbox } from 'lucide-react'
import { Brand } from '@/components/Brand'

export default function App() {
  return (
    <>
      <header className="border-b bg-surface">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-4 sm:px-8">
          <Brand />
          <h1 className="border-l pl-3 text-muted-foreground">Dashboard</h1>
        </div>
      </header>
      <main className="grid min-h-[65vh] place-items-center p-4">
        <div className="text-center">
          <Toolbox aria-hidden="true" className="mx-auto mb-3 text-muted-foreground" size={20} />
          <h2 className="text-base font-semibold">No tools available yet</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Tools will appear here as they’re added.
          </p>
        </div>
      </main>
    </>
  )
}
