import { ChevronDown, ChevronRight, RefreshCw, Search, X } from 'lucide-react'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { paletteShortcut } from '@/core/search'
import { initial, observeTabs, type Manager, type State } from './browser-tabs'
import { closeBlock, filter, type Tab } from './tab-manager'
import { TabRow } from './TabRow'
import { DuplicateTabsView } from './DuplicateTabsView'
import { matches, stats } from './duplicates'

function Confirmation({ tab, batch, manager }: { tab?: Tab; batch?: State['confirmation']; manager: Manager }) {
  const ref = useRef<HTMLDialogElement>(null)
  const cancel = batch ? manager.cancelBatch : manager.cancel
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog ref={ref} aria-labelledby="close-heading" aria-describedby="close-description"
      className="m-auto w-96 max-w-[calc(100vw-2rem)] rounded-lg border bg-surface p-5 text-foreground shadow-lg backdrop:bg-black/35"
      onKeyDown={event => {
        if (paletteShortcut(event.nativeEvent)) event.stopPropagation()
        if (event.repeat && ['Enter', ' '].includes(event.key)) event.preventDefault()
      }}
      onCancel={() => cancel()} onClose={() => { if (ref.current && !ref.current.open) cancel() }}>
      <h2 id="close-heading" className="text-base font-semibold">
        {batch ? 'Close ' + count(batch.count, 'duplicate tab') + '?' : 'Close tab?'}
      </h2>
      <div id="close-description" className="mt-3 wrap-anywhere">
        {tab && <>
          <bdi className="line-clamp-3 font-medium">{tab.name}</bdi>
          <p className="text-[13px] text-muted-foreground">{tab.host}</p>
        </>}
        {batch && <p>{count(batch.count, 'tab')} in {count(batch.windows, 'window')} will be closed.
          At least one tab in each group will be kept.</p>}
        <p className="mt-3">{tab?.pinned && 'This tab is pinned. '}Unsaved changes may be lost.</p>
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="secondary" onClick={() => cancel()}>Cancel</Button>
        <Button className="bg-error text-surface enabled:hover:bg-error enabled:active:bg-error"
          onClick={() => void (batch ? manager.closeSelected(batch) : manager.confirm())}>
          {batch ? 'Close ' + count(batch.count, 'tab') : 'Close tab'}
        </Button>
      </div>
    </dialog>
  )
}

function count(n: number, noun: string) {
  return n + ' ' + noun + (n === 1 ? '' : 's')
}

function Overview({ state, manager }: { state: State; manager: Manager }) {
  const [duplicates, setDuplicates] = useState(false)
  const [allQuery, setAllQuery] = useState('')
  const query = duplicates ? state.duplicateQuery ?? '' : allQuery
  const search = duplicates ? manager.searchDuplicates : setAllQuery
  const [collapsed, setCollapsed] = useState<number[]>([])
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const focused = useRef<HTMLLIElement | null>(null)
  const previous = useRef<number[]>([])
  const matching = useMemo(() => filter(state.groups, allQuery), [state.groups, allQuery])
  const visible = duplicates ? matches(state.duplicates ?? [], state.duplicateQuery ?? '') : []
  const summary = stats(visible, state.selected ?? new Set())
  const extra = state.duplicates?.reduce((n, group) => n + group.members.length - 1, 0)
  const dialogOpen = useRef(false)
  useLayoutEffect(() => {
    if (dialogOpen.current && !state.confirmation && document.activeElement === document.body) input.current?.focus()
    dialogOpen.current = !!state.confirmation
  }, [state.confirmation])
  const searching = !!query.trim()
  const total = state.groups.reduce((sum, group) => sum + group.tabs.length, 0)
  const hits = matching.reduce((sum, group) => sum + group.tabs.length, 0)
  const sizes = useMemo(() => new Map(state.groups.map(group => [group.id, group.tabs.length])), [state.groups])

  useLayoutEffect(() => {
    if (duplicates) { focused.current = null; return }
    if (collapsed.some(id => !sizes.has(id))) setCollapsed(collapsed.filter(id => sizes.has(id)))
    const lost = focused.current
    if (lost && !lost.isConnected) {
      focused.current = null
      if (document.activeElement === document.body) {
        const index = previous.current.indexOf(Number(lost.querySelector('button')?.dataset.tab))
        const buttons = list.current!.querySelectorAll<HTMLButtonElement>('[data-tab]')
        const target = buttons[Math.min(index, buttons.length - 1)] ?? input.current
        target?.focus()
      }
    }
    previous.current = matching.flatMap(group =>
      !searching && collapsed.includes(group.id) ? [] : group.tabs.map(tab => tab.id))
  }, [matching, collapsed, sizes, searching, duplicates])

  function clear() {
    search('')
    input.current?.focus()
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-6">
      <div role="group" aria-label="Tab views" className="mb-3 inline-flex rounded-md border bg-surface p-0.5 text-[13px]">
        {(['All Tabs', 'Duplicates'] as const).map(label => (
          <button key={label} aria-pressed={duplicates === (label === 'Duplicates')} disabled={state.running}
            className="rounded-sm px-3 py-1.5 font-medium text-muted-foreground tabular-nums hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary aria-pressed:bg-background aria-pressed:text-foreground"
            onClick={() => {
              const next = label === 'Duplicates'
              if (duplicates === next) return
              manager.searchDuplicates('')
              setDuplicates(next)
            }}>
            {label}{extra !== undefined && ' (' + (label === 'Duplicates' ? extra : total) + ')'}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <div className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md border border-control-border bg-surface px-3 focus-within:outline-2 focus-within:outline-primary">
          <Search size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
          <input ref={input} aria-label={duplicates ? 'Search duplicates' : 'Search tabs'} value={query} autoComplete="off" spellCheck={false}
            readOnly={state.running} placeholder={duplicates ? 'Search duplicates…' : 'Search tabs by title, hostname or URL'}
            className="min-w-0 flex-1 outline-none placeholder:text-muted-foreground"
            onChange={event => search(event.target.value)}
            onKeyDown={event => {
              if (query && event.key === 'Escape' && !event.nativeEvent.isComposing) { event.preventDefault(); clear() }
            }} />
          {query && <button aria-label="Clear search" className="p-1 focus-visible:outline-primary" onClick={clear}><X size={16} /></button>}
        </div>
        <Button variant="secondary" disabled={state.loading || state.running} onClick={() => void manager.refresh()}>
          <RefreshCw size={15} aria-hidden="true" />Refresh
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 py-2 text-[13px] text-muted-foreground">
        <p className="tabular-nums">{extra !== undefined && (duplicates
          ? <>{searching && 'Matching · '}{count(summary.extra, 'extra tab')} · {count(summary.groups, 'group')} · {count(summary.total, 'tab')} · {summary.available} closable</>
          : <>{searching && hits + ' of '}{count(total, 'tab')} · {count(matching.length, 'window')}</>)}</p>
        <button className="py-1 hover:underline focus-visible:outline-primary" onClick={() => void manager.revoke()}
          title="Disables tab access until you allow it again">Revoke tab access</button>
      </div>
      <p role="status" className="pb-2 text-[13px] empty:sr-only">
        {state.loading ? 'Refreshing tabs…' : state.error || state.message}
      </p>
      {duplicates ? <DuplicateTabsView groups={visible} state={state} manager={manager} summary={summary} /> : <>
      {!matching.length && !state.loading && !state.error && (
        <p role="status" className="border-t py-6 text-center text-muted-foreground">
          {searching ? 'No tabs match your search.' : 'No available tabs.'}
        </p>
      )}
      <div ref={list} onFocus={event => { focused.current = event.target.closest('li') }}>
        {matching.map(group => {
          const expanded = searching || !collapsed.includes(group.id)
          const Icon = expanded ? ChevronDown : ChevronRight
          return (
            <section key={group.id} className="mb-4">
              <h2>
                <button className="flex h-10 w-full items-center gap-2 border-y px-2 text-[13px] font-semibold focus-visible:outline-2 focus-visible:outline-primary"
                  aria-expanded={expanded} aria-disabled={searching} onClick={() => {
                    if (!searching) setCollapsed(expanded ? [...collapsed, group.id] : collapsed.filter(id => id !== group.id))
                  }}>
                  <Icon size={16} aria-hidden="true" />{group.label}
                  {group.focused && <span className="text-xs font-normal text-muted-foreground">Focused</span>}
                  <span className="ml-auto pr-1 font-normal text-muted-foreground tabular-nums">{count(group.tabs.length, 'tab')}</span>
                </button>
              </h2>
              {expanded && <ul>
                {group.tabs.map(tab => <TabRow key={tab.id} tab={tab} manager={manager} busy={state.busy.includes(tab.id)}
                  block={closeBlock(tab, sizes.get(group.id)!, !!state.identified)} />)}
              </ul>}
            </section>
          )
        })}
      </div>
      </>}
      {(state.pending || state.confirmation) && <Confirmation tab={state.pending} batch={state.confirmation} manager={manager} />}
    </div>
  )
}

const headings = {
  checking: 'Checking tab access…', required: 'Tab access required', requesting: 'Waiting for tab access…',
  denied: 'Tab access denied', revoked: 'Tab access was removed.', error: 'Could not verify tab access.',
  private: 'Tab Manager is unavailable in private windows.', unavailable: 'Tab management is unavailable in this browser.',
}

export default function TabManager() {
  const [state, setState] = useState(initial)
  const ref = useRef<Manager | null>(null)
  useLayoutEffect(() => {
    const manager = observeTabs(setState)
    ref.current = manager
    return () => manager.stop()
  }, [])

  const { access } = state
  if (access === 'granted' && ref.current) return <Overview state={state} manager={ref.current} />
  if (access === 'granted') return null
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <h2 role="status" className="font-semibold">{headings[access]}</h2>
      {['required', 'revoked', 'denied', 'requesting'].includes(access) && (
        <>
          <p className="mt-2 max-w-lg text-muted-foreground">Aiob Tools needs tab titles and URLs to search and manage open tabs. Tab information stays local and is never saved.</p>
          <Button className="mt-4" disabled={access === 'requesting'} onClick={() => void ref.current?.request()}>
            {access === 'denied' ? 'Try again' : 'Allow tab access'}
          </Button>
        </>
      )}
      {access === 'error' && <Button className="mt-3" onClick={() => void ref.current?.check()}>Retry</Button>}
    </div>
  )
}
