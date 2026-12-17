import { Check, Monitor, Moon, Sun } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Button } from '@/components/ui/button'
import { paletteShortcut } from '@/core/search'
import { useTheme } from '@/hooks/useTheme'

const choices = [
  { value: 'system', label: 'System', icon: Monitor },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
] as const

export function ThemeSelector() {
  const { preference, select, error } = useTheme()
  const selected = choices.findIndex(choice => choice.value === preference)
  const { label, icon: Icon } = choices[selected] ?? choices[0]
  const title = 'Change theme, current preference ' + label
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [initialIndex, setInitialIndex] = useState<number>()
  const open = initialIndex !== undefined

  useEffect(() => {
    if (!open) return
    function outside(event: PointerEvent) {
      if (!trigger.current?.parentElement?.contains(event.target as Node)) setInitialIndex(undefined)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  function close() {
    setInitialIndex(undefined)
    trigger.current?.focus()
  }

  function navigate(event: KeyboardEvent) {
    if (event.defaultPrevented || event.nativeEvent.isComposing) return
    if (open && paletteShortcut(event.nativeEvent)) {
      close()
      return
    }
    if (event.altKey || event.ctrlKey || event.metaKey) return
    // Shift+Tab stays inside the wrapper, so its blur handler won't dismiss the menu.
    const backToTrigger = event.shiftKey && event.key === 'Tab' && event.target !== trigger.current
    if (open && (backToTrigger || (!event.shiftKey && event.key === 'Escape'))) {
      event.preventDefault()
      close()
      return
    }
    if (event.shiftKey) return
    const items = Array.from(menu.current?.querySelectorAll('button') ?? [])
    const index = items.findIndex(item => item === event.target)
    let next: number
    switch (event.key) {
      case 'ArrowDown': next = (index + 1) % choices.length; break
      case 'ArrowUp': next = index < 0 ? choices.length - 1 : (index + choices.length - 1) % choices.length; break
      case 'Home': next = 0; break
      case 'End': next = choices.length - 1; break
      default: return
    }
    event.preventDefault()
    if (open) items[next]?.focus()
    else setInitialIndex(next)
  }

  return (
    <>
      <div
        className="relative"
        onKeyDown={navigate}
        onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) setInitialIndex(undefined)
        }}
      >
        <Button
          ref={trigger}
          variant="secondary"
          className="size-8 px-0 text-muted-foreground"
          aria-label={title}
          title={title}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          onClick={() => setInitialIndex(open ? undefined : selected)}
        >
          <Icon size={16} aria-hidden="true" />
        </Button>
        {open && (
          <div
            ref={menu}
            id={id}
            role="menu"
            aria-label="Theme"
            className="absolute top-full right-0 z-10 mt-1 w-36 rounded-md border bg-surface p-1 text-sm text-foreground shadow-sm"
          >
            {choices.map(({ value, label, icon: ItemIcon }, index) => (
              <button
                key={value}
                type="button"
                role="menuitemradio"
                aria-checked={value === preference}
                tabIndex={-1}
                autoFocus={index === initialIndex}
                className="flex h-8 w-full cursor-pointer items-center gap-2 rounded-sm px-2 hover:bg-background focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                onClick={() => {
                  close()
                  void select(value)
                }}
              >
                <ItemIcon size={16} aria-hidden="true" />
                {label}
                {value === preference && <Check size={16} className="ml-auto text-primary" aria-hidden="true" />}
              </button>
            ))}
          </div>
        )}
      </div>
      {error && <p role="alert" className="order-last w-full text-xs text-error">{error}</p>}
    </>
  )
}
