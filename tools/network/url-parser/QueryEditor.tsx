import { Copy, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { memo, useLayoutEffect, useRef, type RefObject } from 'react'
import { Button } from '@/components/ui/button'
import { add, edit, remove, textareaText, type Parameter } from './url-parser'

type Props = {
  rows: Parameter[]
  changed: boolean
  update: (rows?: Parameter[]) => void
  copy: (value: string) => void
}

const columns = 'grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)_2rem_2rem] items-start gap-1 sm:gap-2'
const icon = 'flex size-8 items-center justify-center rounded-sm text-muted-foreground hover:bg-background focus-visible:outline-2 focus-visible:outline-primary'

type Actions = {
  change: (id: number, field: 'key' | 'value', text: string) => void
  drop: (index: number) => void
  copy: Props['copy']
}

const ParameterRow = memo(function ParameterRow({ row, index, actions }: {
  row: Parameter; index: number; actions: RefObject<Actions>
}) {
  const number = index + 1
  const warning = 'encoding-' + row.id
  const broken = (['key', 'value'] as const).filter(field => {
    const original = row.original?.[field]
    return original?.malformed && original.text === row[field]
  })
  return (
    <div>
      <div className={columns}>
        {(['key', 'value'] as const).map(field => (
          <textarea key={field} rows={1} data-key={field === 'key' ? row.id : undefined}
            aria-label={(field === 'key' ? 'Key' : 'Value') + ' for parameter ' + number}
            aria-describedby={broken.includes(field) ? warning : undefined}
            className="field-sizing-content max-h-32 min-h-8 w-full min-w-0 resize-none rounded-md border border-control-border bg-surface px-2 py-1.5 font-mono leading-4.5 focus-visible:outline-2 focus-visible:outline-primary"
            spellCheck={false} autoComplete="off" autoCorrect="off" autoCapitalize="off"
            value={textareaText(row[field])} onChange={e => actions.current.change(row.id, field, e.target.value)} />
        ))}
        <button className={icon} aria-label={'Copy value for parameter ' + number} onClick={() => actions.current.copy(row.value)}>
          <Copy size={15} aria-hidden="true" />
        </button>
        <button className={icon + ' hover:text-error'} aria-label={'Remove parameter ' + number} onClick={() => actions.current.drop(index)}><Trash2 size={15} aria-hidden="true" /></button>
      </div>
      {!!broken.length && <p id={warning} className="mt-1 text-xs text-error">
        Invalid encoding. Showing raw {broken.join(' and ')} until edited.
      </p>}
    </div>
  )
})

export function QueryEditor({ rows, changed, update, copy }: Props) {
  const list = useRef<HTMLDivElement>(null)
  const plus = useRef<HTMLButtonElement>(null)
  const focus = useRef<number | 'add' | null>(null)
  // Keep handlers current without re-rendering hundreds of unchanged rows on each keystroke.
  const handlers: Actions = {
    change: (id, field, text) => update(edit(rows, id, field, text)),
    drop(index) {
      const row = rows[index]!
      const edited = row.key !== (row.original?.key.text ?? '') || row.value !== (row.original?.value.text ?? '')
      if (edited && !window.confirm('Remove this parameter and discard its edits?')) return
      focus.current = rows[index + 1]?.id ?? rows[index - 1]?.id ?? 'add'
      update(remove(rows, row.id))
    },
    copy,
  }
  const actions = useRef(handlers)
  useLayoutEffect(() => { actions.current = handlers })

  useLayoutEffect(() => {
    if (focus.current === null) return
    const key = list.current?.querySelector<HTMLTextAreaElement>('[data-key="' + focus.current + '"]')
    focus.current = null
    const target = key ?? plus.current
    target?.focus()
  }, [rows])

  function clear(reset: boolean) {
    if (changed && !window.confirm(reset ? 'Discard query edits and restore the original parameters?' : 'Clear all parameters and discard query edits?')) return
    focus.current = 'add'
    update(reset ? undefined : [])
  }

  return (
    <section className="min-w-0">
      <div className="flex min-h-10 flex-wrap items-center gap-x-3 border-b">
        <h2 className="mr-auto font-semibold">Query parameters ({rows.length})</h2>
        <button className="flex h-8 items-center gap-1 hover:underline focus-visible:outline-primary disabled:text-muted-foreground disabled:opacity-60"
          disabled={!changed} onClick={() => clear(true)}><RotateCcw size={14} aria-hidden="true" />Reset changes</button>
        <button className="h-8 hover:underline focus-visible:outline-primary disabled:opacity-50"
          disabled={!rows.length} onClick={() => clear(false)}>Clear all</button>
      </div>
      {rows.length > 0 && <div className={columns + ' py-2 text-xs font-medium text-muted-foreground'} aria-hidden="true">
        <span>Key</span><span>Value</span>
      </div>}
      <div ref={list} className="-mx-1 max-h-72 space-y-2 overflow-y-auto overscroll-contain p-1">
        {!rows.length && <p className="py-2 text-muted-foreground">No query parameters.</p>}
        {rows.map((row, index) => <ParameterRow key={row.id} row={row} index={index} actions={actions} />)}
      </div>
      <Button ref={plus} variant="secondary" className="mt-2 h-8 px-3" onClick={() => {
        const next = add(rows)
        focus.current = next.at(-1)!.id
        update(next)
      }}><Plus size={15} aria-hidden="true" />Add parameter</Button>
    </section>
  )
}
