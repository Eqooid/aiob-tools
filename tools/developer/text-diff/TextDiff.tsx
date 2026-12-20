import { ArrowLeftRight, Copy, FileDiff, Pencil, Trash2 } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useToolWorkspace } from '@/core/workspace'
import { createComparison } from './comparison'
import { DiffViewer } from './DiffViewer'
import { empty, quantity, stats, summaryText, swap, type Documents } from './text'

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
  const { original, modified, result } = state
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

  function edit(documents: Documents, focus = false) {
    comparison.cancel()
    copyRevision.current++
    focusEditor.current = focus
    setBusy(false)
    setFeedback(undefined)
    setWorkspace(documents)
  }

  function compare() {
    if (busy || blank) return
    copyRevision.current++
    setFeedback(undefined)
    setBusy(true)
    comparison.run(state, outcome => {
      copyRevision.current++
      setBusy(false)
      setFeedback(undefined)
      if (typeof outcome === 'string') setFeedback({ message: outcome, error: true })
      else setWorkspace({ original, modified, result: outcome })
    })
  }

  async function copy(side: keyof Documents) {
    const revision = ++copyRevision.current
    setFeedback(undefined)
    try {
      await navigator.clipboard.writeText(state[side])
      if (revision === copyRevision.current) setFeedback({ message: 'Copied ' + side + ' text.', error: false })
    } catch {
      if (revision === copyRevision.current) setFeedback({ message: 'Could not copy text.', error: true })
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
        <Button disabled={blank} aria-disabled={busy} className="aria-disabled:opacity-60"
          onClick={() => result ? edit({ original, modified }, true) : compare()}>
          {result ? <Pencil size={16} aria-hidden="true" /> : <FileDiff size={16} aria-hidden="true" />}
          {result ? 'Edit' : busy ? 'Comparing…' : 'Compare'}
        </Button>
        <Button variant="secondary" disabled={blank} onClick={() => edit(swap(state))}>
          <ArrowLeftRight size={16} aria-hidden="true" /> Swap
        </Button>
        <p role="status" className="order-last w-full text-[13px] tabular-nums empty:sr-only md:order-none md:w-auto md:flex-1 md:px-2">
          {busy && <span className="sr-only">Comparing texts…</span>}
          {result && summaryText(result.summary)}
          {feedback && <span className={feedback.error ? 'text-error' : 'text-success'}>{feedback.message}</span>}
        </p>
        <Button variant="secondary" className="ml-auto" disabled={blank} onClick={clear}>
          <Trash2 size={16} aria-hidden="true" /> Clear
        </Button>
      </div>
      {result ? <DiffViewer rows={result.rows} /> : (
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
