import { Search } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { ToolSearch } from '@/components/shared/ToolSearch'
import { Button } from '@/components/ui/button'
import { resolveTool, catalogHash } from '@/core/dashboard'
import { paletteShortcut } from '@/core/search'

export function CommandPalette() {
  const trigger = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const composing = useRef(false)
  const restoreSelection = useRef<() => void>(undefined)
  const [open, setOpen] = useState(false)

  function show() {
    if (dialog.current?.open) return
    // Native dialog focus restoration can collapse an editor selection.
    const editor = document.activeElement
    if (editor instanceof HTMLTextAreaElement || editor instanceof HTMLInputElement) {
      const { selectionStart, selectionEnd, selectionDirection } = editor
      if (selectionStart !== null && selectionEnd !== null) {
        restoreSelection.current = () => {
          if (document.activeElement === editor) {
            editor.setSelectionRange(selectionStart, selectionEnd, selectionDirection ?? 'none')
          }
        }
      }
    }
    dialog.current?.showModal()
    setOpen(true)
  }

  useEffect(() => {
    function shortcut(event: globalThis.KeyboardEvent) {
      if (event.defaultPrevented || !paletteShortcut(event)) return
      event.preventDefault()
      if (!event.repeat) show()
    }
    document.addEventListener('keydown', shortcut)
    return () => document.removeEventListener('keydown', shortcut)
  }, [])

  function close() {
    composing.current = false
    dialog.current?.close()
    restoreSelection.current?.()
    restoreSelection.current = undefined
    setOpen(false)
  }

  function select(id: string) {
    close()
    if (resolveTool(location.hash)?.id === id) return
    trigger.current?.focus()
    location.hash = catalogHash(id)
  }

  function handleKey(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== 'Tab') return
    // Keep Tab within the dialog even at the browser chrome boundary.
    const controls = event.currentTarget.querySelectorAll<HTMLElement>('input, button:not([tabindex="-1"])')
    const first = controls[0]
    const last = controls[controls.length - 1]
    if (event.target === (event.shiftKey ? first : last)) {
      event.preventDefault()
      const target = event.shiftKey ? last : first
      target?.focus()
    }
  }

  return (
    <>
      <Button
        variant="secondary"
        ref={trigger}
        className="ml-auto h-8 px-2 text-[13px]"
        aria-label="Search tools"
        title="Search tools"
        aria-haspopup="dialog"
        onClick={show}
      >
        <Search size={16} aria-hidden="true" />
        <span className="hidden sm:inline">Search tools</span>
        <kbd className="hidden font-sans text-xs text-muted-foreground md:inline">
          {navigator.platform.startsWith('Mac') ? '⌘ K' : 'Ctrl K'}
        </kbd>
      </Button>
      <dialog
        ref={dialog}
        aria-label="Search tools"
        className="mx-auto mt-[min(12dvh,6rem)] max-h-[82dvh] w-[calc(100%-2rem)] max-w-[540px] rounded-lg border bg-surface p-3 text-foreground shadow-md backdrop:bg-black/30 open:flex open:flex-col open:gap-2"
        onKeyDown={handleKey}
        onCompositionStart={() => { composing.current = true }}
        onCompositionEnd={() => { composing.current = false }}
        onCancel={event => {
          event.preventDefault()
          if (!composing.current) close()
        }}
      >
        {open && <ToolSearch onOpen={select} onClose={close} />}
      </dialog>
    </>
  )
}
