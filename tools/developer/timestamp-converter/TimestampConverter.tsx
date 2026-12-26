import { Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useToolWorkspace } from '@/core/workspace'
import { bases, formats, initial, parseCalendar, parseTimestamp, relative, results, snapshot, type TimestampWorkspace } from './timestamp'
import { CopyValue, TimezoneList } from './TimezoneList'

const focus = 'focus-visible:outline-2 focus-visible:outline-primary'
const control = 'block h-9 w-full min-w-0 rounded-md border border-control-border bg-surface px-2.5 font-normal placeholder:text-muted-foreground ' + focus
const label = 'grid min-w-0 gap-1.5 font-medium'

function Clock({ ns, copy, capture }: { ns?: bigint; copy: (text: string) => void; capture: () => void }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    let timer: number | undefined
    function tick() { setNow(Date.now()) }
    function sync() {
      window.clearInterval(timer)
      if (!document.hidden) {
        tick()
        timer = window.setInterval(tick, 1000)
      }
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])
  const seconds = String(Math.floor(now / 1000))
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b pb-3">
      <span className="text-muted-foreground">Current Unix time</span>
      <div className="flex items-center gap-1">
        <code className="font-medium">{seconds}</code>
        <CopyValue label="current Unix time" text={seconds} copy={copy} />
      </div>
      <Button variant="secondary" className="h-8 px-3" onClick={capture}>Use current time</Button>
      {ns !== undefined && <span className="text-muted-foreground sm:ml-auto">Selected time · {relative(ns, now)}</span>}
    </div>
  )
}

export default function TimestampConverter() {
  const [state, setState] = useToolWorkspace('timestamp-converter', initial)
  const { input, format, calendar, mode, zones } = state
  const numeric = mode === 'Timestamp / ISO'
  const parsed = useMemo(() => numeric ? parseTimestamp(input, format) : parseCalendar(calendar),
    [numeric, input, format, calendar])
  const ns = 'ns' in parsed ? parsed.ns : undefined
  const output = useMemo(() => ns === undefined ? undefined : results(ns), [ns])
  const error = 'error' in parsed ? parsed.error : ''
  const [feedback, setFeedback] = useState('')
  const first = useRef<HTMLInputElement>(null)
  const revision = useRef(0)

  function change(next: Partial<TimestampWorkspace>, message = '') {
    revision.current++
    setFeedback(message)
    setState(current => ({ ...current, ...next }))
  }

  async function copy(value: string) {
    const current = ++revision.current
    setFeedback('')
    try {
      await navigator.clipboard.writeText(value)
      if (current === revision.current) setFeedback('Copied')
    } catch {
      if (current === revision.current) setFeedback('Copy failed. Select and copy the value manually.')
    }
  }

  function clear() {
    change(numeric ? { input: '' } : { calendar: initial.calendar })
    first.current?.focus()
  }

  const blank = numeric ? !input : !calendar.date && calendar.time === '00:00:00' && calendar.milliseconds === '000'
  const fields = [
    ['date', 'Date', 'YYYY-MM-DD'], ['time', 'Time', 'HH:mm:ss'], ['milliseconds', 'Milliseconds', '000'],
  ] as const
  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 px-3 py-4 text-[13px] sm:px-6">
      <Clock ns={ns} copy={copy} capture={() => change(snapshot(state, Date.now()),
        numeric ? 'Current time captured.' : 'Current time captured in UTC.')} />
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Input mode" className="inline-flex rounded-md border bg-surface p-0.5">
          {(['Timestamp / ISO', 'Date & Time'] as const).map(name => (
            <button key={name} aria-pressed={mode === name} onClick={() => change({ mode: name })}
              className={'h-8 rounded-sm px-3 font-medium text-muted-foreground hover:text-foreground aria-pressed:bg-primary/10 aria-pressed:text-primary ' + focus}>
              {name}
            </button>
          ))}
        </div>
        <p role="status" className="text-muted-foreground empty:sr-only max-sm:order-last">{feedback}</p>
        <button className={'ml-auto flex h-8 items-center gap-1.5 px-1 enabled:hover:underline disabled:opacity-50 ' + focus}
          disabled={blank} onClick={clear}><Trash2 size={15} aria-hidden="true" />Clear</button>
      </div>
      <div>
        {numeric ? (
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
            <label className={label}>Timestamp or ISO date
              <input ref={first} value={input} spellCheck={false} autoComplete="off" autoCapitalize="off"
                aria-invalid={!!error} aria-describedby="timestamp-help" className={control + ' font-mono'}
                placeholder="Enter a Unix timestamp, .NET ticks or an ISO date" onChange={e => change({ input: e.target.value })} />
            </label>
            <label className={label}>Input format
              <select className={control} value={format} onChange={e => change({ format: formats[e.target.selectedIndex]! })}>
                {formats.map(name => <option key={name}>{name}</option>)}
              </select>
            </label>
          </div>
        ) : (
          <div role="group" aria-label="Calendar fields" aria-invalid={!!error} aria-describedby="timestamp-help"
            className="grid grid-cols-2 gap-3 md:grid-cols-[1fr_1fr_0.85fr_1.35fr_1fr]">
            {fields.map(([key, title, placeholder]) => (
              <label key={key} className={label}>{title}
                <input ref={key === 'date' ? first : undefined} value={calendar[key]} placeholder={placeholder}
                  className={control + ' font-mono'} autoComplete="off" spellCheck={false} aria-describedby="timestamp-help"
                  onChange={e => change({ calendar: { ...calendar, [key]: e.target.value } })} />
              </label>
            ))}
            <label className={label + ' max-sm:col-span-2'}>Time basis
              <select className={control} value={calendar.basis}
                onChange={e => change({ calendar: { ...calendar, basis: bases[e.target.selectedIndex]! } })}>
                {bases.map(name => <option key={name}>{name}</option>)}
              </select>
            </label>
            {calendar.basis === 'Explicit UTC offset' && <label className={label}>UTC offset
              <input value={calendar.offset} placeholder="+05:30" className={control + ' font-mono'}
                autoComplete="off" spellCheck={false} aria-describedby="timestamp-help"
                onChange={e => change({ calendar: { ...calendar, offset: e.target.value } })} />
            </label>}
          </div>
        )}
        <p id="timestamp-help" className={'mt-2 empty:hidden ' + (error ? 'text-error' : 'text-muted-foreground')}>
          {error || (numeric && format === 'Auto detect' && 'format' in parsed
            ? 'Interpreted as ' + parsed.format + '. Change the format if needed.'
            : numeric && format === '.NET UTC Ticks' ? 'Ticks are interpreted as UTC.'
              : !numeric ? 'Use YYYY-MM-DD and HH:mm:ss.' : '')}
        </p>
      </div>
      {output && <div className="grid gap-5 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] xl:gap-8">
        <section className="min-w-0">
          <h2 className="flex min-h-11 items-center border-b font-semibold">Timestamp formats</h2>
          <dl>
            {Object.entries(output.values).map(([name, value]) => (
              <div key={name} className="grid min-h-11 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 border-b py-1 sm:grid-cols-[9rem_minmax(0,1fr)_auto]">
                <dt className="text-muted-foreground">{name === 'ISO 8601' ? 'ISO 8601 UTC' : name}</dt>
                <dd className="font-mono wrap-anywhere">{value}</dd>
                <dd className="max-sm:col-start-2 max-sm:row-span-2 max-sm:row-start-1"><CopyValue label={name} text={value} copy={copy} /></dd>
              </div>
            ))}
          </dl>
          {!!output.reduced.length && <p className="mt-2 text-xs text-muted-foreground">
            Rounded down to whole units for {output.reduced.join(', ')}.
          </p>}
        </section>
        <TimezoneList zones={zones} ms={output.ms} fraction={output.fraction} copy={copy}
          change={(zones, message) => change({ zones }, message)} />
      </div>}
    </div>
  )
}
