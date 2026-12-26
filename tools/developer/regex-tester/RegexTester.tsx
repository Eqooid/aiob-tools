import { Copy, Trash2 } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useToolWorkspace } from '@/core/workspace'
import { schedule } from './execution'
import { MatchList } from './MatchList'
import { flags, initial, summary, timeout, toggle, type Draft, type Response } from './regex'
import { TestEditor } from './TestEditor'

const focus = 'focus-visible:outline-2 focus-visible:outline-primary'
const editor = 'block min-h-9 w-full resize-y rounded-md border border-control-border bg-surface px-3 py-2 font-mono text-[13px] leading-5 placeholder:text-muted-foreground ' + focus
const action = 'inline-flex h-7 items-center gap-1 px-1 text-xs enabled:hover:underline disabled:opacity-50 ' + focus

export default function RegexTester() {
  const [draft, setDraft] = useToolWorkspace('regex-tester', initial)
  const { pattern, text, replacement, mode } = draft
  const [response, setResponse] = useState<Response>()
  const [composing, setComposing] = useState(false)
  const [feedback, setFeedback] = useState('')
  const revision = useRef(0)
  const patternInput = useRef<HTMLTextAreaElement>(null)
  const replacementInput = useRef<HTMLTextAreaElement>(null)

  useLayoutEffect(() => {
    if (composing || draft.timedOut) return
    return schedule(draft, reply => {
      if ('error' in reply.outcome && reply.outcome.timedOut) {
        setDraft(current => current === draft ? { ...current, timedOut: true } : current)
      } else setResponse(reply)
    })
  }, [draft, composing])

  function change(patch: Partial<Draft>) {
    revision.current++
    setFeedback('')
    setResponse(undefined)
    setDraft({ ...draft, ...patch, timedOut: false })
  }

  async function copy(value: string) {
    const current = ++revision.current
    setFeedback('')
    try {
      await navigator.clipboard.writeText(value)
      if (current === revision.current) setFeedback('Copied')
    } catch {
      if (current === revision.current) setFeedback('Copy failed. Select and copy manually.')
    }
  }

  function clear() {
    if ((pattern || text || replacement) && !window.confirm('Clear the pattern, test string and replacement?')) return
    change({ pattern: '', text: '', replacement: '' })
    patternInput.current?.focus()
  }

  const outcome = response?.outcome
  const problem = outcome && 'error' in outcome ? outcome : undefined
  const result = outcome && 'matches' in outcome ? outcome : undefined
  const error = draft.timedOut ? timeout : problem?.error
  const status = error || (result ? summary(result) : !pattern ? 'Enter a pattern to start.' : composing ? '' : 'Processing…')
  return (
    <div className="flex min-w-0 flex-1 flex-col px-3 pb-4 text-[13px] sm:px-6"
      onCompositionStart={() => { setComposing(true); setResponse(undefined) }}
      onCompositionEnd={() => setComposing(false)}>
      <div className="flex flex-wrap items-center gap-3 py-3">
        <div role="group" aria-label="Regex mode" className="inline-flex rounded-md border bg-surface p-0.5">
          {(['Match', 'Replace'] as const).map(name => (
            <button key={name} aria-pressed={mode === name} onClick={() => { if (mode !== name) change({ mode: name }) }}
              className={'h-8 rounded-sm px-3 font-medium text-muted-foreground hover:text-foreground aria-pressed:bg-primary/10 aria-pressed:text-primary ' + focus}>
              {name}
            </button>
          ))}
        </div>
        <span className="text-muted-foreground max-sm:order-last">JavaScript (ECMAScript)</span>
        <Button variant="secondary" disabled={!pattern && !text && !replacement} className="ml-auto h-8 px-3"
          onClick={clear}><Trash2 size={15} aria-hidden="true" />Clear</Button>
      </div>
      <div className="grid gap-x-5 gap-y-1 md:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0">
          <div className="flex h-8 items-center gap-2">
            <label htmlFor="pattern" className="mr-auto font-semibold">Pattern</label>
            <button className={action} disabled={!pattern} onClick={() => copy(pattern)}>
              <Copy size={14} aria-hidden="true" />Copy pattern
            </button>
            <button className={action} disabled={!pattern} onClick={() => {
              change({ pattern: '' }); patternInput.current?.focus()
            }}>Clear pattern</button>
          </div>
          <textarea id="pattern" rows={1} ref={patternInput} className={editor} placeholder="Enter a raw pattern without / delimiters"
            autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} value={pattern}
            aria-invalid={problem?.field === 'pattern'} aria-describedby="regex-status"
            onChange={event => change({ pattern: event.target.value })} />
        </div>
        <fieldset>
          <legend className="flex h-8 items-center font-semibold">Flags</legend>
          <div className="flex gap-1">
            {flags.map(([flag, label, help]) => (
              <button key={flag} aria-label={label + ' (' + flag + ')'} title={label + ' — ' + help}
                aria-pressed={draft.flags.includes(flag)} onClick={() => change({ flags: toggle(draft.flags, flag) })}
                className={'h-9 w-9 rounded-md border bg-surface font-mono hover:border-muted-foreground aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:font-semibold aria-pressed:text-primary ' + focus}>
                {flag}
              </button>
            ))}
          </div>
        </fieldset>
      </div>
      {mode === 'Replace' && <div className="mt-2">
        <div className="flex h-8 items-center justify-between">
          <label htmlFor="replacement" className="font-semibold">Replacement</label>
          <button disabled={!replacement} className={action} onClick={() => {
            change({ replacement: '' }); replacementInput.current?.focus()
          }}>Clear replacement</button>
        </div>
        <textarea id="replacement" rows={2} ref={replacementInput} className={editor}
          autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false}
          aria-invalid={problem?.field === 'replacement'} aria-describedby="regex-status"
          placeholder="Use $1 or $<name> for captures. Leave empty to remove matches."
          value={replacement} onChange={event => change({ replacement: event.target.value })} />
      </div>}
      <div className="flex min-h-10 flex-wrap items-center gap-x-3 py-1">
        <p role="status" id="regex-status" className={error ? 'text-error' : 'text-muted-foreground'}>{status}</p>
        {result && response && <span className="text-xs text-muted-foreground tabular-nums" title="Worker processing time">
          {response.duration < 1 ? '<1' : Math.round(response.duration)} ms
        </span>}
        <p role="status" className="ml-auto empty:sr-only">{feedback}</p>
      </div>
      <div className="grid flex-1 grid-rows-[minmax(18rem,40dvh)_minmax(24rem,55dvh)] overflow-hidden rounded-md border bg-surface md:h-0 md:min-h-[21rem] md:grid-cols-2 md:grid-rows-[minmax(0,1fr)]">
        <TestEditor text={text} matches={result?.matches} invalid={problem?.field === 'text'} update={text => change({ text })} />
        <div className="flex min-h-0 min-w-0 flex-col border-t md:border-t-0 md:border-l">
          {mode === 'Replace' && <div className="flex min-h-0 flex-[1.2] flex-col border-b">
            <div className="flex min-h-11 items-center justify-between gap-2 border-b px-3">
              <label htmlFor="output" className="font-semibold">Output</label>
              <Button variant="secondary" className="h-8 px-2 text-xs" disabled={result?.output === undefined}
                onClick={() => copy(result?.output ?? '')}><Copy size={14} aria-hidden="true" />Copy output</Button>
            </div>
            <textarea id="output" readOnly spellCheck={false} className={'min-h-0 flex-1 resize-none p-3 font-mono leading-5 focus-visible:-outline-offset-2 ' + focus}
              value={result?.output ?? ''} />
          </div>}
          <MatchList text={text} result={result} copy={copy} />
        </div>
      </div>
    </div>
  )
}
