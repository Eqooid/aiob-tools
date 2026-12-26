import { ChevronRight, Copy } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { values, type Match, type Result } from './regex'

type Props = {
  result?: Result
  text: string
  copy: (value: string) => void
}

const content = 'font-mono text-[13px] leading-5 whitespace-pre-wrap wrap-anywhere'

function Capture({ label, value }: { label: string; value?: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,3fr)] gap-3 py-0.5">
      <dt className="font-mono wrap-anywhere">{label}</dt>
      <dd className={content}>{value || <span className="font-sans text-muted-foreground">
        {value === undefined ? 'Unmatched' : 'Empty string'}
      </span>}</dd>
    </div>
  )
}

function MatchRow({ match, index, text, copy }: { match: Match; index: number; text: string; copy: Props['copy'] }) {
  const [open, expand] = useState(false)
  const { start, end, captures, named } = match
  const value = text.slice(start, end)
  return (
    <li className="border-b last:border-0">
      <div className="flex items-center gap-1 px-2">
        <button className="flex min-h-11 min-w-0 flex-1 items-center gap-2 py-1 text-left focus-visible:outline-2 focus-visible:outline-primary"
          aria-expanded={open} onClick={() => expand(!open)}>
          <ChevronRight size={15} aria-hidden="true" className={'shrink-0 text-muted-foreground ' + (open ? 'rotate-90' : '')} />
          <span className="text-xs text-muted-foreground tabular-nums"><span className="sr-only">Match </span>#{index + 1}</span>
          <span className="min-w-0 flex-1 truncate font-mono">{value ? value.slice(0, 120) + (value.length > 120 ? '…' : '')
            : <span className="font-sans text-muted-foreground">Zero-length match</span>}</span>
          <span className="shrink-0 font-mono text-xs text-muted-foreground">{start}–{end}</span>
        </button>
        <button aria-label={'Copy match ' + (index + 1)} onClick={() => copy(value)}
          className="flex size-8 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-background focus-visible:outline-2 focus-visible:outline-primary">
          <Copy size={15} aria-hidden="true" />
        </button>
      </div>
      {open && <div className="space-y-2 bg-background px-4 py-3">
        <p className="text-xs text-muted-foreground tabular-nums">Start {start} · End {end} · Length {end - start}</p>
        {value && <pre className={content}>{value}</pre>}
        {!!captures.length && <>
          <h4 className="font-medium">Capture groups</h4>
          <dl>{captures.map((group, i) => <Capture key={i} label={String(i + 1)} value={group} />)}</dl>
        </>}
        {!!named.length && <>
          <h4 className="font-medium">Named groups</h4>
          <dl>{named.map(([name, group]) => <Capture key={name} label={name} value={group} />)}</dl>
        </>}
      </div>}
    </li>
  )
}

export function MatchList({ text, result, copy }: Props) {
  const matches = result?.matches ?? []
  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <div className="flex min-h-11 flex-wrap items-center gap-2 border-b px-3 py-1">
        <h3 className="mr-auto font-semibold">Matches</h3>
        <Button variant="secondary" className="h-8 px-2 text-xs" disabled={!matches.length}
          onClick={() => copy(values(text, matches))}>
          <Copy size={14} aria-hidden="true" />{result?.limit ? 'Copy displayed matches' : 'Copy all matches'}
        </Button>
      </div>
      {!!matches.length && <p className="border-b px-3 py-1.5 text-xs text-muted-foreground">
        UTF-16 positions start at 0. End is exclusive.
      </p>}
      <ol className="relative min-h-0 flex-1 overflow-y-auto [contain:size]">
        {matches.map((match, index) => <MatchRow key={index} match={match} index={index} text={text} copy={copy} />)}
      </ol>
    </section>
  )
}
