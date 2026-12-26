import { useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { limits } from './extract-links'
import { categories, defaults, filterLinks, scoped, select, toggle, type Filters, type Results } from './links'
import { LinkRow } from './LinkRow'
import type { Session } from './session'

const control = 'h-8 min-w-0 rounded-md border border-control-border bg-surface px-1 text-xs disabled:opacity-50'

function Export({ scope, disabled, run }: {
  scope: string; disabled: boolean; run: (format: 'TXT' | 'CSV') => void
}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  function close() {
    setOpen(false)
    trigger.current?.focus()
  }
  return (
    <div className="relative" onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
    }} onKeyDown={event => { if (event.key === 'Escape') close() }}>
      <Button ref={trigger} className="h-8 px-3 text-xs" variant="secondary" disabled={disabled}
        aria-label={'Export ' + scope.toLowerCase()} aria-expanded={open} onClick={() => setOpen(!open)}>
        Export
      </Button>
      {open && <div className="absolute top-full right-0 mt-1 w-28 rounded-md border bg-surface p-1 shadow-sm">
        {(['TXT', 'CSV'] as const).map(format => (
          <button key={format} className="block w-full rounded px-2 py-2 text-left hover:bg-background"
            onClick={() => { close(); run(format) }}>Export {format}</button>
        ))}
      </div>}
    </div>
  )
}

export function LinkResults({ results, session, message, failed }: {
  results: Results; session: Session; message?: string; failed?: boolean
}) {
  const { links, unique, skipped, partial } = results
  const duplicates = links.length - unique
  const [filters, setFilters] = useState(defaults)
  const [ids, setIds] = useState(new Set<number>())
  const [count, setCount] = useState(limits.batch)
  const [scope, setScope] = useState('Filtered')
  const hosts = useMemo(() => [...new Set(links.map(link => link.hostname).filter(Boolean))].sort(), [links])
  const visible = useMemo(() => filterLinks(links, filters), [links, filters])
  const total = visible.length
  const active = filters.query || filters.host || filters.category || filters.deduplicate
  const rows = scoped(results, visible, ids, scope)

  function selection(next: Set<number>) {
    session.resetAction()
    setIds(next)
    setScope(next.size ? 'Selected' : 'Filtered')
  }

  function change(patch: Partial<Filters>) {
    const next = { ...filters, ...patch }
    selection(select(filterLinks(links, next), ids))
    setFilters(next)
    setCount(limits.batch)
  }

  return (
    <section aria-label="Extracted links" className="space-y-2 [&_input]:accent-primary [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-primary">
      <div role="status" className="space-y-1 text-xs text-muted-foreground">
        {!!links.length && <p>{links.length} {links.length === 1 ? 'link' : 'links'} · {unique} unique · {duplicates} {duplicates === 1 ? 'duplicate' : 'duplicates'}</p>}
        {partial && <p className="font-medium text-foreground">Extraction limit reached. Showing partial results.</p>}
        {!!skipped && <p>{skipped} unsupported, invalid or oversized {skipped === 1 ? 'link' : 'links'} skipped.</p>}
        {links.some(link => link.truncated) && <p>Some metadata was truncated. See link details.</p>}
        {!links.length && !partial && <p>{skipped ? 'No supported URLs.' : 'No links found.'}</p>}
      </div>
      {!!links.length && <>
        <input className={control + ' w-full px-2 placeholder:text-muted-foreground'} type="search" aria-label="Search links"
          placeholder="Search links" autoComplete="off" spellCheck={false} value={filters.query}
          onChange={event => change({ query: event.target.value })} />
        <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2">
          <select className={control} aria-label="Link category" value={filters.category}
            onChange={event => change({ category: event.target.value })}>
            <option value="">All links</option>
            {[...categories, 'Download'].map(category => <option key={category}>{category}</option>)}
          </select>
          <select className={control} aria-label="Hostname" value={filters.host}
            onChange={event => change({ host: event.target.value })}>
            <option value="">All hostnames</option>
            {hosts.map(host => <option key={host}>{host}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
          <label className="flex h-6 items-center gap-2">
            <input type="checkbox" checked={filters.deduplicate} onChange={event => change({ deduplicate: event.target.checked })} />
            Hide duplicate URLs
          </label>
          {active && <button className="h-6 hover:underline" onClick={() => change(defaults)}>Clear filters</button>}
        </div>
        <div className="sticky top-0 z-10 space-y-2 border-y bg-background py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 px-1">
            <label className="mr-auto flex items-center gap-2">
              <input type="checkbox" className="size-4" disabled={!total} checked={!!total && ids.size === total}
                ref={input => { if (input) input.indeterminate = !!ids.size && ids.size < total }}
                onChange={event => selection(event.target.checked ? select(visible) : new Set())} />
              Select all
            </label>
            <span role="status">{total} of {links.length}{!!ids.size && ' · ' + ids.size + ' selected'}</span>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-1.5">
            <select className={control} aria-label="Copy and export scope" value={scope}
              onChange={event => { session.resetAction(); setScope(event.target.value) }}>
              <option value="All">All ({links.length})</option>
              <option value="Filtered">Filtered ({total})</option>
              <option value="Selected" disabled={!ids.size}>Selected ({ids.size})</option>
            </select>
            <Button className="h-8 px-2 text-xs" variant="secondary" disabled={!rows.length}
              aria-label={'Copy ' + scope.toLowerCase()} onClick={() => session.act('Copy', rows)}>Copy</Button>
            <Export scope={scope} disabled={!rows.length} run={format => session.act(format, rows)} />
          </div>
          <p role="status" className={'empty:sr-only ' + (failed ? 'text-error' : 'text-success')}>{message}</p>
        </div>
        {!total && <p role="status" className="text-muted-foreground">No links match your filters.</p>}
        {total > count && <p className="text-xs text-muted-foreground">Showing {count} of {total} results</p>}
        <ol className="bg-surface [&_:focus]:scroll-mt-28">
          {visible.slice(0, count).map(link => (
            <LinkRow key={link.position} link={link} checked={ids.has(link.position)}
              change={() => selection(toggle(ids, link.position))} act={session.act} />
          ))}
        </ol>
        {count < total && <Button variant="secondary" className="w-full" onClick={() => setCount(count + limits.batch)}>
          Load more
        </Button>}
      </>}
    </section>
  )
}
