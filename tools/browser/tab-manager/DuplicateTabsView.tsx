import { ChevronDown, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type { Manager, State } from './browser-tabs'
import { closable, stats, type Duplicate } from './duplicates'

const focus = 'scroll-mb-24 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
const checkbox = 'size-4 shrink-0 accent-primary disabled:opacity-60 ' + focus

type Props = {
  groups: Duplicate[]
  state: State
  manager: Manager
  summary: ReturnType<typeof stats>
}

export function DuplicateTabsView({ groups, state, manager, summary }: Props) {
  const [collapsed, setCollapsed] = useState(new Set<number>())
  const selected = state.selected ?? new Set<number>()
  const busy = !!(state.running || state.loading || state.stale || state.busy.length || state.error)
  const locked = busy || !state.identified
  const searching = !!state.duplicateQuery?.trim()
  if (!groups.length) {
    if (state.loading || state.error) return null
    return <p role="status" className="border-t py-6 text-center text-muted-foreground">
      {searching ? 'No duplicates match your search.' : 'No duplicate tabs found.'}
    </p>
  }

  return (
    <>
      {!state.identified ? <p className="pb-3 text-muted-foreground">Dashboard identity unavailable. Refresh to retry.</p>
        : !summary.available && <p className="pb-3 text-muted-foreground">All duplicate tabs are protected.</p>}
      {groups.map(group => {
        const { checked, available, total } = stats([group], selected)
        const expanded = !collapsed.has(group.id)
        const Icon = expanded ? ChevronDown : ChevronRight
        const { tab: first, label } = group.members[0]!
        return (
          <section className="mb-4" key={group.id}>
            <div className="flex items-center gap-3 border-y px-3">
              <input type="checkbox" className={checkbox} disabled={locked || !available}
                aria-label={'Select closable tabs for ' + first.name + ', ' + label + ', tab ' + (first.index + 1)}
                checked={!!available && checked === available}
                ref={el => { if (el) el.indeterminate = checked > 0 && checked < available }}
                onChange={e => manager.choose(group, e.target.checked ? 'select' : 'deselect')} />
              <h2 className="min-w-0 flex-1">
                <button aria-expanded={expanded} className={'flex min-h-11 w-full items-center gap-2 py-1 text-left text-[13px] ' + focus}
                  onClick={() => {
                    const next = new Set(collapsed)
                    if (expanded) next.add(group.id)
                    else next.delete(group.id)
                    setCollapsed(next)
                  }}>
                  <Icon size={16} aria-hidden="true" className="shrink-0" />
                  <span className="grid min-w-0 flex-1 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:gap-4">
                    <bdi className="truncate font-semibold">{first.name}</bdi>
                    <span className="truncate text-muted-foreground">{first.host}</span>
                  </span>
                  <span className="shrink-0 text-muted-foreground tabular-nums">
                    {checked > 0 && checked + ' selected · '}{total} tabs
                  </span>
                </button>
              </h2>
            </div>
            {expanded && <ul>
              {group.members.map(member => {
                const { tab, protection, label } = member
                const location = label + ' · Tab ' + (tab.index + 1)
                const name = tab.name + ', ' + location
                const keep = group.keep === tab.id
                return (
                  <li key={tab.id} className={'flex min-h-12 items-center gap-3 border-b px-3 py-1 text-[13px] ' +
                    (selected.has(tab.id) ? 'bg-primary/10' : 'bg-surface hover:bg-background')}>
                    <input type="checkbox" className={checkbox} checked={selected.has(tab.id)}
                      disabled={locked || !closable(group, member)}
                      aria-label={'Select ' + name + (keep ? ', kept' : '') + (protection ? ', protected, ' + protection : '')}
                      onChange={e => manager.choose(group, e.target.checked ? 'select' : 'deselect', tab.id)} />
                    <div className="min-w-0 flex-1">
                      <bdi className="block truncate font-medium" title={tab.name}>{tab.name}</bdi>
                      <div className="text-xs text-muted-foreground">
                        {location}{protection && ' · Protected (' + protection + ')'}
                      </div>
                    </div>
                    <button aria-pressed={keep} aria-label={'Keep ' + name} disabled={locked}
                      className={'min-h-8 w-12 shrink-0 font-medium hover:underline aria-pressed:text-primary ' + focus}
                      onClick={() => manager.choose(group, 'keep', tab.id)}>{keep ? 'Kept' : 'Keep'}</button>
                    <Button variant="secondary" className="h-8 shrink-0 scroll-mb-24 px-2" disabled={busy}
                      aria-label={'Switch to ' + name} onClick={() => void manager.act(tab, 'switch')}>Switch</Button>
                  </li>
                )
              })}
            </ul>}
          </section>
        )
      })}
      <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 border-t bg-surface px-2 py-2 text-[13px]">
        <span role="status" className="mr-auto tabular-nums">{summary.checked} selected</span>
        <button className={'px-2 py-1 hover:underline disabled:opacity-50 ' + focus}
          disabled={!summary.checked || state.running} onClick={() => manager.searchDuplicates(state.duplicateQuery ?? '')}>Clear selection</button>
        <Button disabled={locked || !summary.checked || selected.size !== summary.checked}
          className="bg-error text-surface enabled:hover:bg-error enabled:active:bg-error"
          onClick={manager.reviewSelection}>Close selected ({summary.checked})</Button>
      </div>
    </>
  )
}
