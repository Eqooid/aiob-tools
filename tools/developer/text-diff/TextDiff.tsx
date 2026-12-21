import { ArrowLeftRight, ChevronDown, ChevronUp, Copy, FileDiff, Pencil, Trash2 } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useToolWorkspace } from '@/core/workspace'
import { createComparison } from './comparison'
import { DiffViewer } from './DiffViewer'
import { OptionsMenu } from './OptionsMenu'
import { browse, neighbor, select, switchView } from './presentation'
import { report } from './report'
import { defaults, draft, empty, quantity, shortcut, stats, summaryText, swap, type Documents } from './text'

function Counts({ text }: { text: string }) {
  const [counts, setCounts] = useState(() => stats(text))
  useEffect(() => {
    const timer = setTimeout(() => setCounts(stats(text)), text.length > 65536 ? 180 : 0)
    return () => clearTimeout(timer)
  }, [text])
  return (
    <span className="text-xs font-normal text-muted-foreground tabular-nums">
      {quantity(counts.lines, 'line')} · {quantity(counts.characters, 'character')}
    </span>
  )
}

export default function TextDiff() {
  const [state, setWorkspace] = useToolWorkspace('text-diff', empty)
  const { original, modified, result, view = 'side', options = defaults, position = { page: 0 } } = state
  const filtered = Object.values(options).some(Boolean)
  const previous = result && neighbor(result, view, position, -1)
  const next = result && neighbor(result, view, position, 1)
  const [comparison] = useState(createComparison)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{ message: string; error: boolean }>()
  const copyRevision = useRef(0)
  const first = useRef<HTMLTextAreaElement>(null)
  const focusEditor = useRef(false)
  const blank = !original && !modified

  useLayoutEffect(() => comparison.cancel, [comparison])
  useLayoutEffect(() => {
    if (focusEditor.current) {
      first.current?.focus()
      focusEditor.current = false
    }
  }, [state])

  function edit(documents: Documents, focus = false, settings = options) {
    comparison.cancel()
    copyRevision.current++
    focusEditor.current = focus
    setBusy(false)
    setFeedback(undefined)
    setWorkspace(draft(state, documents, settings))
  }

  function compare() {
    if (busy || blank) return
    copyRevision.current++
    setFeedback(undefined)
    setBusy(true)
    comparison.run(state, outcome => {
      copyRevision.current++
      setBusy(false)
      setFeedback(typeof outcome === 'string' ? { message: outcome, error: true } : undefined)
      if (typeof outcome !== 'string') setWorkspace({ ...state, result: outcome, position: select(outcome, view, 0) })
    })
  }

  function navigate(index: number | undefined) {
    if (result && index !== undefined) setWorkspace({ ...state, position: select(result, view, index) })
  }

  useEffect(() => {
    function handle(event: KeyboardEvent) {
      if (!event.altKey && !event.ctrlKey && !event.metaKey) return
      const blocked = !!document.querySelector('dialog[open], [role="menu"], :popover-open') ||
        (event.target instanceof Element && !!event.target.closest('input, [contenteditable], header'))
      if (result && event.target instanceof HTMLTextAreaElement) return
      const action = shortcut(event, !!result, blocked)
      if (action === 'compare' && !busy && !blank) {
        event.preventDefault()
        compare()
      } else if (action === 1 || action === -1) {
        const index = action === 1 ? next : previous
        if (index === undefined) return
        event.preventDefault()
        navigate(index)
      }
    }
    document.addEventListener('keydown', handle)
    return () => document.removeEventListener('keydown', handle)
  })

  async function copy(side: keyof Documents | 'diff') {
    const revision = ++copyRevision.current
    setFeedback(undefined)
    try {
      const text = side === 'diff' ? result && report(result, options) : state[side]
      if (text === undefined) {
        setFeedback({ message: 'Diff exceeds the 4 MiB copy limit.', error: true })
        return
      }
      await navigator.clipboard.writeText(text)
      if (revision === copyRevision.current) setFeedback({ message: side === 'diff' ? 'Diff copied.' : 'Copied ' + side + ' text.', error: false })
    } catch {
      if (revision === copyRevision.current) setFeedback({ message: side === 'diff' ? 'Could not copy diff.' : 'Could not copy text.', error: true })
    }
  }

  function clear() {
    if (!blank && window.confirm('Clear both texts? This will remove the original and modified text from this workspace.')) {
      edit(empty, true)
    }
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col px-3 pb-3 sm:px-6 sm:pb-5">
      <div className="flex flex-wrap items-center gap-2 py-3 [&_button]:h-8 [&_button]:px-3">
        <Button title={result ? undefined : 'Compare (Ctrl+Enter or ⌘+Enter)'} disabled={blank} aria-disabled={busy} className="aria-disabled:opacity-60"
          onClick={() => result ? edit({ original, modified }, true) : compare()}>
          {result ? <Pencil size={16} aria-hidden="true" /> : <FileDiff size={16} aria-hidden="true" />}
          {result ? 'Edit' : busy ? 'Comparing…' : 'Compare'}
        </Button>
        <Button variant="secondary" disabled={blank} onClick={() => edit(swap(state))}>
          <ArrowLeftRight size={16} aria-hidden="true" /> Swap
        </Button>
        <OptionsMenu options={options} change={settings => edit({ original, modified }, false, settings)} />
        <p role="status" className="order-last w-full text-[13px] tabular-nums max-md:empty:sr-only md:order-none md:w-auto md:flex-1 md:px-2">
          {busy && <span className="sr-only">Comparing texts…</span>}
          {feedback && <span className={feedback.error ? 'text-error' : 'text-success'}>{feedback.message}</span>}
        </p>
        {result && (
          <Button variant="secondary" disabled={!result.groups.length} onClick={() => copy('diff')}>
            <Copy size={15} aria-hidden="true" /> Copy Diff
          </Button>
        )}
        <Button variant="secondary" className={result ? '' : 'ml-auto'} disabled={blank} onClick={clear}>
          <Trash2 size={16} aria-hidden="true" /> Clear
        </Button>
      </div>
      {result ? (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px]">
            <div role="group" aria-label="Comparison view" className="flex rounded-md border bg-surface p-0.5">
              {(['side', 'unified'] as const).map(mode => (
                <button key={mode} type="button" aria-pressed={mode === view}
                  className="h-7 cursor-pointer rounded-sm px-3 font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary aria-pressed:bg-primary/10 aria-pressed:text-primary"
                  onClick={() => {
                    if (mode !== view) setWorkspace({ ...state, view: mode, position: switchView(result, mode, position) })
                  }}>
                  {mode === 'side' ? 'Side by Side' : 'Unified'}
                </button>
              ))}
            </div>
            <p role="status" className="order-last w-full tabular-nums md:order-none md:w-auto">
              {summaryText(result.summary, filtered)}
            </p>
            {!!result.groups.length && (
              <div className="ml-auto flex items-center gap-2">
                <Button variant="secondary" className="size-8 px-0" aria-label="Previous Change"
                  title="Previous Change (Alt+K)" disabled={previous === undefined} onClick={() => navigate(previous)}>
                  <ChevronUp size={16} aria-hidden="true" />
                </Button>
                <span role="status" className="tabular-nums">
                  <span className="sr-only">Change </span>
                  {position.active === undefined ? '–' : position.active + 1} of {result.groups.length}
                </span>
                <Button variant="secondary" className="size-8 px-0" aria-label="Next Change"
                  title="Next Change (Alt+J)" disabled={next === undefined} onClick={() => navigate(next)}>
                  <ChevronDown size={16} aria-hidden="true" />
                </Button>
              </div>
            )}
          </div>
          <DiffViewer result={result} view={view} position={position}
            onPage={page => setWorkspace({ ...state, position: browse(result, view, page) })} />
        </>
      ) : (
        <div className="grid flex-1 grid-rows-2 overflow-hidden rounded-md border md:grid-cols-2 md:grid-rows-1">
          {(['original', 'modified'] as const).map(side => (
            <div key={side} className="flex min-w-0 flex-col first:border-b md:first:border-r md:first:border-b-0">
              <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 border-b px-3 py-1 text-[13px]">
                <label className="font-semibold" htmlFor={side}>{side === 'original' ? 'Original' : 'Modified'}</label>
                <Counts text={state[side]} />
                <Button variant="secondary" className="ml-auto h-8 px-2 text-xs" aria-label={'Copy ' + side + ' text'}
                  disabled={!state[side]} onClick={() => copy(side)}>
                  <Copy size={15} aria-hidden="true" /> Copy
                </Button>
              </div>
              <textarea id={side} ref={side === 'original' ? first : undefined}
                className="min-h-64 w-full flex-1 resize-none bg-surface p-4 font-mono text-[13px] leading-5 placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                placeholder={'Paste ' + side + ' text'} value={state[side]}
                onChange={event => edit({ original, modified, [side]: event.target.value })}
                autoCapitalize="off" autoComplete="off" autoCorrect="off" spellCheck={false} wrap="off" />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
