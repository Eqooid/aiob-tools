import { Copy, Trash2 } from 'lucide-react'
import { memo, useCallback, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Button } from '@/components/ui/button'
import { useToolWorkspace } from '@/core/workspace'
import { formatUuid, serialize, type OutputFormat } from './format'
import { generateBatch, initialWorkspace, type UuidWorkspace } from './uuid'

const focus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
const field = 'h-8 rounded-md border border-control-border bg-surface px-2 text-sm font-medium ' + focus
const options = { uppercase: 'Uppercase', hyphens: 'Hyphens', braces: 'Braces' } as const

// One tab stop for the whole list, even with 1,000 identifiers.
function moveFocus(event: KeyboardEvent<HTMLButtonElement>) {
  const row = event.currentTarget.closest('li')
  if (!row) return
  const target = {
    ArrowUp: row.previousElementSibling,
    ArrowDown: row.nextElementSibling,
    Home: row.parentElement?.firstElementChild,
    End: row.parentElement?.lastElementChild,
  }[event.key]
  if (target === undefined) return
  event.preventDefault()
  target?.querySelector('button')?.focus()
}

const Results = memo(function Results({ values, copy }: {
  values: readonly string[]
  copy: (value: string) => void
}) {
  return (
    <ol aria-label="Generated UUIDs" className="max-h-[max(12rem,calc(100dvh-22rem))] divide-y overflow-y-auto bg-surface sm:max-h-[max(12rem,calc(100dvh-15rem))]">
      {values.map((value, index) => (
        <li key={index} className="flex items-center gap-2 px-3 py-1 hover:bg-background">
          <code className="flex-1 font-mono text-[13px] break-all select-all">{value}</code>
          <button
            className={'cursor-pointer rounded-md p-2 text-muted-foreground hover:text-primary ' + focus}
            aria-label={'Copy UUID ' + (index + 1)}
            aria-describedby="copy-keys"
            title="Copy UUID"
            tabIndex={index === 0 ? 0 : -1}
            onKeyDown={moveFocus}
            onClick={() => copy(value)}
          >
            <Copy size={16} aria-hidden="true" />
          </button>
        </li>
      ))}
    </ol>
  )
})

export default function UuidGenerator() {
  const [state, setWorkspace] = useToolWorkspace('uuid-generator', initialWorkspace)
  const { version, quantity, batch, uppercase, hyphens, braces, outputFormat } = state
  const quantityRef = useRef<HTMLInputElement>(null)
  const revision = useRef(0)
  const [feedback, setFeedback] = useState<{ message: string; error: boolean; invalid?: boolean }>()
  const values = useMemo(() => batch?.values.map(value =>
    formatUuid(value, { uppercase, hyphens, braces })) ?? [], [batch, uppercase, hyphens, braces])
  const output = useMemo(() => serialize(values, outputFormat), [values, outputFormat])

  function update(change: Partial<UuidWorkspace>) {
    revision.current++
    setFeedback(undefined)
    setWorkspace(current => ({ ...current, ...change }))
  }

  function generate() {
    try {
      update({ batch: generateBatch(version, quantity) })
    } catch (error) {
      revision.current++
      const invalid = error instanceof RangeError
      setFeedback({ error: true, invalid, message: invalid ? error.message : 'Secure UUID generation unavailable.' })
      if (invalid) quantityRef.current?.focus()
    }
  }

  const copy = useCallback(async (text: string) => {
    const current = ++revision.current
    setFeedback(undefined)
    try {
      await navigator.clipboard.writeText(text)
      if (current === revision.current) setFeedback({ error: false, message: 'Copied' })
    } catch {
      if (current === revision.current) {
        setFeedback({ error: true, message: 'Copy failed. Select and copy manually.' })
      }
    }
  }, [])

  function clear() {
    if (!window.confirm('Clear the generated UUIDs?')) return
    update({ batch: undefined })
    quantityRef.current?.focus()
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-3 px-3 py-4 text-[13px] sm:px-6">
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={event => {
          event.preventDefault()
          generate()
        }}
        noValidate
      >
        <label className="grid gap-1">
          Version
          <select className={field} value={version}
            onChange={event => update({ version: event.target.value === 'v7' ? 'v7' : 'v4' })}>
            <option value="v4">UUID v4</option>
            <option value="v7">UUID v7</option>
          </select>
        </label>
        <label className="grid gap-1">
          Quantity
          <input
            className={field + ' w-20'}
            ref={quantityRef}
            inputMode="numeric"
            pattern="[0-9]+"
            autoComplete="off"
            value={quantity}
            aria-invalid={feedback?.invalid}
            aria-describedby={feedback?.invalid ? 'feedback' : undefined}
            onChange={event => update({ quantity: event.target.value })}
          />
        </label>
        <Button className="h-8 px-3 text-sm" type="submit">{batch ? 'Regenerate' : 'Generate'}</Button>
        <div className="flex flex-wrap items-center gap-3 sm:ml-auto">
          {Object.entries(options).map(([key, label]) => (
            <label key={key} className="flex h-8 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                className={'size-4 cursor-pointer accent-primary ' + focus}
                checked={state[key as keyof typeof options]}
                onChange={event => update({ [key]: event.target.checked })}
              />
              {label}
            </label>
          ))}
        </div>
      </form>
      <section className="flex flex-col overflow-hidden rounded-md border">
        <div className="flex flex-wrap items-center gap-2 border-b p-2 sm:pl-4">
          <div className="mr-auto flex flex-wrap items-center gap-x-3 max-sm:w-full">
            <h2 className="font-semibold" aria-live="polite">
              {batch ? (
                <>{values.length.toLocaleString('en-US')} UUID{values.length === 1 ? '' : 's'} · {batch.version}</>
              ) : 'Results'}
            </h2>
            <p id="feedback" role="status">
              {feedback && <span className={feedback.error ? 'text-error' : 'text-success'}>{feedback.message}</span>}
            </p>
          </div>
          <label className="flex items-center gap-2">
            <span className="max-md:sr-only">Output format</span>
            <select className={field + ' max-sm:text-[13px]'} value={outputFormat}
              onChange={event => update({ outputFormat: event.target.value as OutputFormat })}>
              <option value="plain">Plain text</option>
              <option value="json">JSON array</option>
              <option value="comma">Comma-separated</option>
              <option value="sql">SQL list</option>
            </select>
          </label>
          <Button variant="secondary" className="h-8 px-2" disabled={!batch} onClick={() => copy(output)}>
            <Copy className="hidden sm:block" size={16} aria-hidden="true" /> Copy All
          </Button>
          <Button variant="secondary" className="h-8 px-2" disabled={!batch} onClick={clear}>
            <Trash2 className="hidden sm:block" size={16} aria-hidden="true" /> Clear
          </Button>
        </div>
        {batch ? (
          <>
            {outputFormat !== 'plain' && (
              <details className="border-b px-3 py-2">
                <summary className={'cursor-pointer ' + focus}>Preview Copy All</summary>
                <pre tabIndex={0} className={'mt-2 max-h-32 overflow-auto whitespace-pre-wrap break-all select-all ' + focus}>{output}</pre>
              </details>
            )}
            <span id="copy-keys" className="sr-only">Use the up and down arrows to move between UUIDs.</span>
            <Results key={batch.values[0]} values={values} copy={copy} />
          </>
        ) : (
          <p className="bg-surface px-4 py-5 text-muted-foreground">Generate UUIDs to see results here.</p>
        )}
      </section>
    </div>
  )
}
