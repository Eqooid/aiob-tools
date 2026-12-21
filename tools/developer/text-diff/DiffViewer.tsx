import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { pageRange, type DiffResult, type Documents, type Position, type Row, type View } from './text'
import { end as groupEnd, length, unifiedRows } from './presentation'

function Line({ row, side, active }: { row: Row; side: keyof Documents | 'unified'; active: boolean }) {
  const unified = side === 'unified'
  const cell = unified ? row.original ?? row.modified : row[side]
  const changed = cell && row.changed
  const removed = unified ? !!row.original : side === 'original'
  const width = unified ? 'w-[16ch]' : 'w-[10ch]'
  const tint = !cell ? 'bg-background' : !changed ? '' : removed ? 'bg-error/10' : 'bg-success/10'
  const ink = !changed ? 'text-muted-foreground' : removed ? 'text-error' : 'text-success'
  const marker = changed ? removed ? '−' : '+' : ''
  const note = row.changed && (row.original?.terminated === false || row.modified?.terminated === false)
  return (
    <div data-active={active || undefined}>
      <div className={'flex h-6 ' + tint}>
        <span className={'sticky left-0 flex shrink-0 select-none justify-end border-r bg-background tabular-nums ' +
          width + ' ' + ink + (active ? ' shadow-[inset_3px_0_var(--primary)]' : '')}>
          {cell && (
            <span role="img" aria-label={[
              active && 'Current change',
              unified && row.original && 'Original line ' + row.original.line,
              unified && row.modified && 'Modified line ' + row.modified.line,
              !unified && 'Line ' + cell.line,
              changed && (removed ? 'removed' : 'added'),
            ].filter(Boolean).join(', ')} className="flex text-right">
              {unified && <span className="w-[6ch] pr-[1ch] before:content-[attr(data-old)]" data-old={row.original?.line} />}
              <span data-line={unified ? row.modified?.line : cell.line} data-marker={marker}
                className="w-[8ch] before:content-[attr(data-line)] after:inline-block after:w-[3ch] after:text-center after:font-semibold after:content-[attr(data-marker)]" />
            </span>
          )}
        </span>
        {cell && <span className="whitespace-pre px-3 [unicode-bidi:isolate]">{cell.text}</span>}
      </div>
      {note && (
        <div className="flex h-6 select-none">
          <span className={'sticky left-0 shrink-0 border-r bg-background ' + width} />
          {cell && !cell.terminated && <span className="px-3 font-sans text-xs leading-6 italic text-muted-foreground">No newline at end of file</span>}
        </div>
      )}
    </div>
  )
}

type ViewerProps = {
  result: DiffResult
  view: View
  position: Position
  onPage: (page: number) => void
}

export function DiffViewer({ result, view, position, onPage }: ViewerProps) {
  const { page, active } = position
  const total = length(result, view)
  const { start, end, last } = pageRange(total, page)
  const group = active === undefined ? undefined : result.groups[active]
  const unified = view === 'unified'
  const visible = unified ? Array.from(unifiedRows(result, start, end)) : result.rows.slice(start, end)
  const original = useRef<HTMLDivElement>(null)
  const modified = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    for (const pane of [original.current, modified.current]) {
      if (!pane) continue
      const target = pane.querySelector<HTMLElement>('[data-active]')
      pane.scrollTop = target ? Math.max(0, target.offsetTop - 3 * target.offsetHeight) : 0
      pane.scrollLeft = 0
    }
  }, [view, page, active])

  return (
    <div className="flex min-h-64 flex-1 flex-col overflow-hidden rounded-md border">
      <div className="relative flex-1">
        <div className={'absolute inset-0 grid divide-x ' + (unified ? 'grid-cols-1' : 'grid-cols-2')}>
          {(unified ? ['unified'] as const : ['original', 'modified'] as const).map(side => {
            const left = side !== 'modified'
            const title = unified ? 'Unified' : left ? 'Original' : 'Modified'
            return (
              <section key={side} className="flex min-h-0 min-w-0 flex-col">
                <h2 className="flex h-11 shrink-0 items-center border-b px-3 text-[13px] font-semibold">{unified ? <><span className="mr-5 font-mono text-xs text-muted-foreground">Old · New</span>Unified</> : title}</h2>
                <div ref={left ? original : modified} role="region" aria-label={title + ' lines'} tabIndex={0}
                  className="relative flex-1 overflow-x-scroll overflow-y-auto bg-surface font-mono text-[13px] leading-6 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                  onScroll={event => {
                    // Reserve equal horizontal scrollbar space so both panes have the same vertical range.
                    const other = left ? modified.current : original.current
                    const top = event.currentTarget.scrollTop
                    if (other && other.scrollTop !== top) other.scrollTop = top
                  }}>
                  <div className="w-max min-w-full py-1">
                    {visible.map((row, i) => <Line key={i} row={row} side={side}
                      active={!!group && start + i >= group[view] && start + i < groupEnd(group, view)} />)}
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
              onClick={() => onPage(target)}>
              <Icon size={16} aria-hidden="true" />
            </Button>
          ))}
          <span role="status" className="px-2 text-xs tabular-nums">
            Rows {start + 1}–{end} of {total}
          </span>
        </nav>
      )}
    </div>
  )
}
