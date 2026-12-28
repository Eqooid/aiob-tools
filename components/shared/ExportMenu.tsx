import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'

export function ExportMenu({ scope, disabled, run }: {
  scope: string; disabled: boolean; run: (format: 'TXT' | 'CSV') => void
}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  function close() {
    setOpen(false)
    trigger.current?.focus()
  }
  return (
    <div className="relative" onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
    }} onKeyDown={event => { if (event.key === 'Escape') close() }}>
      <Button ref={trigger} className="h-8 px-3 text-xs" variant="secondary" disabled={disabled}
        aria-label={'Export ' + scope.toLowerCase()} aria-expanded={open} onClick={() => setOpen(!open)}>
        Export
      </Button>
      {open && <div className="absolute top-full right-0 mt-1 w-28 rounded-md border bg-surface p-1 shadow-sm">
        {(['TXT', 'CSV'] as const).map(format => (
          <button key={format} className="block w-full rounded px-2 py-2 text-left hover:bg-background"
            onClick={() => { close(); run(format) }}>Export {format}</button>
        ))}
      </div>}
    </div>
  )
}
