import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { pageRange, type Documents, type Row } from './text'

function Line({ row, side }: { row: Row; side: keyof Documents }) {
  const cell = row[side]
  const changed = cell && row.changed
  const removed = side === 'original'
  const tint = !cell ? 'bg-background' : !changed ? '' : removed ? 'bg-error/10' : 'bg-success/10'
  const ink = !changed ? 'text-muted-foreground' : removed ? 'text-error' : 'text-success'
  const marker = changed ? removed ? '−' : '+' : ''
  const note = row.changed && (row.original?.terminated === false || row.modified?.terminated === false)
  return (
    <div>
      <div className={'flex h-6 ' + tint}>
        <span className={'sticky left-0 flex w-[8ch] shrink-0 select-none justify-end border-r bg-background tabular-nums ' + ink}>
          {cell && (
            <span role="img" aria-label={'Line ' + cell.line + (changed ? removed ? ', removed' : ', added' : '')}
              data-line={cell.line} data-marker={marker}
              className="before:content-[attr(data-line)] after:inline-block after:w-[3ch] after:text-center after:font-semibold after:content-[attr(data-marker)]" />
          )}
        </span>
        {cell && <span className="whitespace-pre px-3 [unicode-bidi:isolate]">{cell.text}</span>}
      </div>
      {note && (
        <div className="flex h-6 select-none">
          <span className="sticky left-0 w-[8ch] shrink-0 border-r bg-background" />
          {cell && !cell.terminated && <span className="px-3 font-sans text-xs leading-6 italic text-muted-foreground">No newline at end of file</span>}
        </div>
      )}
    </div>
  )
}

export function DiffViewer({ rows }: { rows: Row[] }) {
  const [page, setPage] = useState(0)
  const { start, end, last } = pageRange(rows.length, page)
  const visible = rows.slice(start, end)
  const original = useRef<HTMLDivElement>(null)
  const modified = useRef<HTMLDivElement>(null)

  return (
    <div className="flex min-h-64 flex-1 flex-col overflow-hidden rounded-md border">
      <div className="relative flex-1">
        <div className="absolute inset-0 grid grid-cols-2 divide-x">
          {(['original', 'modified'] as const).map(side => {
            const left = side === 'original'
            const title = left ? 'Original' : 'Modified'
            return (
              <section key={side} className="flex min-h-0 min-w-0 flex-col">
                <h2 className="flex h-11 shrink-0 items-center border-b px-3 text-[13px] font-semibold">{title}</h2>
                <div key={page} ref={left ? original : modified} role="region" aria-label={title + ' lines'} tabIndex={0}
                  className="flex-1 overflow-x-scroll overflow-y-auto bg-surface font-mono text-[13px] leading-6 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                  onScroll={event => {
                    // Reserve equal horizontal scrollbar space so both panes have the same vertical range.
                    const other = left ? modified.current : original.current
                    const top = event.currentTarget.scrollTop
                    if (other && other.scrollTop !== top) other.scrollTop = top
                  }}>
                  <div className="w-max min-w-full py-1">
                    {visible.map((row, i) => <Line key={i} row={row} side={side} />)}
                  </div>
                </div>
              </section>
            )
          })}
        </div>
      </div>
      {last > 0 && (
        <nav className="flex flex-wrap items-center justify-center gap-1 border-t p-1.5" aria-label="Comparison pages">
          {[
            { name: 'First page', icon: ChevronFirst, target: 0 },
            { name: 'Previous page', icon: ChevronLeft, target: page - 1 },
            { name: 'Next page', icon: ChevronRight, target: page + 1 },
            { name: 'Last page', icon: ChevronLast, target: last },
          ].map(({ name, icon: Icon, target }, index) => (
            <Button key={name} variant="secondary" className={'size-8 px-0 ' + (index >= 2 ? 'order-last' : '')}
              title={name} aria-label={name} disabled={target < 0 || target > last || target === page}
              onClick={() => setPage(target)}>
              <Icon size={16} aria-hidden="true" />
            </Button>
          ))}
          <span role="status" className="px-2 text-xs tabular-nums">
            Rows {start + 1}–{end} of {rows.length}
          </span>
        </nav>
      )}
    </div>
  )
}
