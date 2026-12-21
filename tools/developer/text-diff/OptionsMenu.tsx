import { SlidersHorizontal } from 'lucide-react'
import { useId, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { defaults, labels, optionKeys, type Options } from './text'

export function OptionsMenu({ options, change }: { options: Options; change: (next: Options) => void }) {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const count = optionKeys.filter(key => options[key]).length
  return (
    <div onBlur={event => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
        event.currentTarget.querySelector<HTMLElement>('[popover]')?.hidePopover()
      }
    }}>
      <Button variant="secondary" ref={trigger} popoverTarget={id}>
        <SlidersHorizontal size={15} aria-hidden="true" />
        Options{count ? ' (' + count + ')' : ''}
      </Button>
      <div id={id} popover="auto" role="group" aria-label="Comparison options"
        className="fixed inset-auto m-0 w-72 max-w-[calc(100vw-1rem)] rounded-md border bg-surface p-2 text-[13px] text-foreground shadow-sm"
        onBeforeToggle={event => {
          if (event.newState !== 'open') return
          const rect = trigger.current!.getBoundingClientRect()
          event.currentTarget.style.left = Math.max(8, Math.min(innerWidth - 296, rect.left)) + 'px'
          event.currentTarget.style.top = rect.bottom + 4 + 'px'
        }}>
        {optionKeys.map(key => (
          <label key={key} className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-2 hover:bg-background">
            <input type="checkbox" className="size-4 accent-primary" checked={options[key]}
              onChange={() => change({ ...options, [key]: !options[key] })} />
            {labels[key]}
          </label>
        ))}
        <div className="mt-1 border-t pt-1">
          <button type="button" disabled={!count} className="w-full cursor-pointer rounded-sm px-2 py-1.5 text-left text-primary enabled:hover:bg-background disabled:cursor-default disabled:text-muted-foreground"
            onClick={() => change(defaults)}>Reset options</button>
        </div>
      </div>
    </div>
  )
}
