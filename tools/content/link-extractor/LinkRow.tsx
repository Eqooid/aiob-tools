import { ChevronRight, Copy, ExternalLink } from 'lucide-react'
import { useState } from 'react'
import type { Link } from './links'
import type { Session } from './session'

const icon = 'flex size-7 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-background hover:text-primary'

function Details({ link }: { link: Link }) {
  const fields = [
    ['Position', String(link.position)], ['Link text', link.text || 'No link text'],
    ['URL', link.url], ['Original href', link.originalHref], ['Classification', link.category],
    ['Protocol', link.protocol], ['Hostname', link.hostname || null], ['Target', link.target],
    ['Rel', link.rel], ['Download', link.download === null ? 'No' : 'Yes'], ['Filename', link.download || null],
  ] as const
  return (
    <div className="pb-3 text-xs">
      <dl className="space-y-1.5">
        {fields.map(([label, value]) => value !== null && (
          <div key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-mono whitespace-pre-wrap wrap-anywhere" dir="auto">{value || '(empty)'}</dd>
          </div>
        ))}
      </dl>
      {link.truncated && <p className="mt-2">Some metadata was truncated.</p>}
    </div>
  )
}

export function LinkRow({ link, checked, change, act }: {
  link: Link; checked: boolean; change: () => void; act: Session['act']
}) {
  const [expanded, setExpanded] = useState(false)
  const { position, text, url, protocol } = link
  return (
    <li className={'border-b px-1 ' + (checked ? 'bg-primary/10' : '')}>
      <div className="flex items-center gap-1 py-1.5">
        <input type="checkbox" className="size-4 shrink-0" aria-label={'Select link ' + position}
          checked={checked} onChange={change} />
        <button className="flex min-w-0 flex-1 items-center gap-1 text-left" aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}>
          <ChevronRight size={14} aria-hidden="true" className={'shrink-0 text-muted-foreground ' + (expanded ? 'rotate-90' : '')} />
          <span className="min-w-0">
            <span dir="auto" className="block truncate font-medium">{text || 'No link text'}</span>
            <span dir="ltr" className="block truncate font-mono text-xs text-muted-foreground">{url}</span>
          </span>
        </button>
        <button className={icon} title="Copy URL" aria-label={'Copy URL ' + position} onClick={() => act('Copy', [link])}>
          <Copy size={15} aria-hidden="true" />
        </button>
        {(protocol === 'http:' || protocol === 'https:') &&
          <button className={icon} title="Open in new tab" aria-label={'Open link ' + position + ' in new tab'}
            onClick={() => act('Open', [link])}>
            <ExternalLink size={15} aria-hidden="true" />
          </button>}
      </div>
      {expanded && <Details link={link} />}
    </li>
  )
}
