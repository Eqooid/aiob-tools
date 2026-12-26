import { Copy, Plus, X } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { canonical, defaults, discover, localZone, zonedTime, zoneFormatter } from './timezone'

const icon = 'inline-flex size-8 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-surface focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-40'

export function CopyValue({ label, text, copy }: { label: string; text?: string; copy: (value: string) => void }) {
  return <button className={icon} disabled={!text} aria-label={'Copy ' + label} onClick={() => text && copy(text)}>
    <Copy size={15} aria-hidden="true" />
  </button>
}

type Props = {
  ms: number
  fraction: string
  zones: string[]
  change: (zones: string[], message: string) => void
  copy: (value: string) => void
}

function ZoneRow({ zone, local, ms, fraction, copy, remove }: Pick<Props, 'ms' | 'fraction' | 'copy'> & {
  zone: string; local: boolean; remove?: () => void
}) {
  const formatter = useMemo(() => zoneFormatter(zone), [zone])
  const time = zonedTime(formatter, ms, fraction)
  return (
    <li className="flex min-h-14 items-center gap-2 border-b py-1">
      <div className="grid min-w-0 flex-1 items-center gap-x-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.45fr)]">
        <div className="min-w-0 wrap-anywhere">
          <span className="font-medium">{zone}</span>{local && <span className="text-xs text-muted-foreground"> (local)</span>}
          <code className="block text-xs text-muted-foreground">{time?.offset}</code>
        </div>
        <code className="wrap-anywhere">{time?.text ?? 'Unavailable'}</code>
      </div>
      <CopyValue label={zone} text={time?.text} copy={copy} />
      <div className="w-8 shrink-0">
        {remove && <button aria-label={'Remove ' + zone} className={icon} onClick={remove}><X size={16} aria-hidden="true" /></button>}
      </div>
    </li>
  )
}

function ZonePicker({ add, close }: { add: (zone: string) => void; close: () => void }) {
  const options = useMemo(discover, [])
  const [query, search] = useState('')
  const [choice, choose] = useState('')
  const term = query.trim().toLowerCase().replaceAll(' ', '_')
  const matching = options.filter(zone => zone.toLowerCase().includes(term))
  const selected = choice || matching[0] || ''
  const control = 'h-8 min-w-0 rounded-md border border-control-border bg-surface px-2 focus-visible:outline-2 focus-visible:outline-primary'
  return (
    <form className="flex flex-wrap items-center gap-2 border-b py-2"
      onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); close() } }}
      onSubmit={e => { e.preventDefault(); if (selected) add(selected) }}>
      <input aria-label="Search time zones" autoFocus autoComplete="off" spellCheck={false}
        placeholder="Search time zones" className={control + ' flex-1 basis-32'} value={query}
        onChange={e => { search(e.target.value); choose('') }} />
      <select aria-label="Matching time zones" className={control + ' flex-1 basis-44'} value={selected}
        disabled={!selected} onChange={e => choose(e.target.value)}>
        {!matching.length && <option value="">No matches</option>}
        {matching.map(zone => <option key={zone}>{zone}</option>)}
      </select>
      <Button type="submit" disabled={!selected} className="h-8 px-3">Add</Button>
    </form>
  )
}

export function TimezoneList({ zones, change, copy, ms, fraction }: Props) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const local = useMemo(localZone, [])
  const required = useMemo(() => defaults(local), [local])
  const all = [...required, ...zones]
  function close() {
    setOpen(false)
    button.current?.focus()
  }
  function add(name: string) {
    const zone = canonical(name)
    if (!zone) return change(zones, 'Time zone unavailable.')
    if (all.includes(zone)) return change(zones, 'Time zone already listed.')
    change([...zones, zone], 'Time zone added.')
    close()
  }
  return (
    <section className="min-w-0">
      <div className="flex min-h-11 items-center justify-between gap-2 border-b">
        <h2 className="font-semibold">Time zones</h2>
        <Button ref={button} className="h-8 px-2 text-xs" variant="secondary" aria-expanded={open}
          onClick={() => setOpen(!open)}>{open ? 'Cancel' : <><Plus size={15} aria-hidden="true" />Add time zone</>}</Button>
      </div>
      {open && <ZonePicker add={add} close={close} />}
      {!local && <p className="py-2 text-muted-foreground">Browser time zone unavailable.</p>}
      <ul>
        {all.map(zone => <ZoneRow key={zone} zone={zone} local={zone === local} ms={ms} fraction={fraction}
          copy={copy} remove={required.includes(zone) ? undefined : () => {
            change(zones.filter(z => z !== zone), 'Time zone removed.')
            close()
          }} />)}
      </ul>
    </section>
  )
}
