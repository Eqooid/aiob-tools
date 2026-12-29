import { ChevronDown, Copy, ExternalLink } from 'lucide-react'
import { useState } from 'react'
import type { ImageRecord } from './images'
import type { SourceStatus } from './extract-images'
import type { Session } from './session'
import { ImageThumbnail } from './ImageThumbnail'
import type { PreviewQueue } from './preview-queue'

function size(width: number | null, height: number | null) {
  return width === null && height === null ? 'Unknown' : (width ?? '?') + ' × ' + (height ?? '?')
}

function sourceText(value: string | null, status: SourceStatus) {
  if (status === 'omitted') return 'Omitted for privacy'
  if (status === 'oversized') return 'Exceeds metadata limit'
  return value
}

export function Details({ image }: { image: ImageRecord }) {
  const fields = {
    URL: image.url, 'Original src': sourceText(image.originalSrc, image.originalSrcStatus), Source: image.sourceType,
    Filename: image.filename, Hostname: image.hostname, 'Estimated format (URL)': image.format,
    'Intrinsic size': size(image.naturalWidth, image.naturalHeight),
    'Rendered size (CSS px)': size(image.renderedWidth, image.renderedHeight),
    'Aspect ratio': image.ratio ?? 'Unknown', Orientation: image.orientation,
    Alt: image.alt, Title: image.title, Loading: image.loading, 'Load status': image.status,
    Srcset: sourceText(image.srcset, image.srcsetStatus),
    'Inside picture': image.insidePicture ? 'Yes' : 'No',
    'Document position': image.position, 'Metadata truncated': image.truncated ? 'Yes' : 'No',
  }
  return <dl className="space-y-1.5 border-t p-2 text-xs [overflow-wrap:anywhere]">
    {Object.entries(fields).map(([label, value]) => <div key={label}>
      <dt className="text-muted-foreground">{label}</dt>
      <dd dir="auto" className={'whitespace-pre-wrap ' + (['URL', 'Original src', 'Srcset'].includes(label) ? 'font-mono' : '')}>
        {value === null ? 'Missing' : value === '' ? 'Empty' : value}
      </dd>
    </div>)}
  </dl>
}

const action = 'inline-flex size-7 shrink-0 items-center justify-center rounded hover:bg-background'

export function ImageRow({ image, grid, checked, toggle, act, queue }: {
  queue?: PreviewQueue
  image: ImageRecord; grid: boolean; checked: boolean; toggle: () => void; act: Session['act']
}) {
  const [expanded, setExpanded] = useState(false)
  const name = image.filename || image.hostname
  const intrinsic = size(image.naturalWidth, image.naturalHeight)
  return <li className={'min-w-0 bg-surface ' + (grid ? 'rounded-md border' : 'border-b')}>
    {grid && <div className="flex h-16 items-center justify-center gap-1 overflow-hidden bg-background text-xs">
      {queue && <ImageThumbnail queue={queue} url={image.url} />}
      <div className="flex min-w-0 flex-col items-center">
        <span className="max-w-full truncate font-medium" title="Intrinsic size">{intrinsic}</span>
        <span className="max-w-full truncate text-muted-foreground">{image.orientation === 'Unknown' ? image.status : image.orientation}</span>
      </div>
    </div>}
    <div className={'flex items-center gap-1 px-1.5 py-2 ' + (grid ? 'flex-wrap' : '')}>
      <input type="checkbox" className="mx-1 size-4 shrink-0" checked={checked}
        aria-label={'Select image ' + image.position} onChange={toggle} />
      {!grid && queue && <ImageThumbnail queue={queue} url={image.url} />}
      <div className={'min-w-0 flex-1 ' + (grid ? 'order-first basis-full px-1' : '')}>
        <p dir="auto" className="truncate font-medium" title={name}>{name}</p>
        <p className="truncate text-xs text-muted-foreground" title="Intrinsic size and URL-based format estimate">
          {!grid && intrinsic + ' · '}{image.format}{(!queue || grid) && ' · ' + image.hostname}
        </p>
        {queue && !grid && <p className="truncate text-xs text-muted-foreground" title={image.hostname}>{image.hostname}</p>}
      </div>
      <div className="ml-auto flex">
        <button className={action} aria-label={'Copy URL for image ' + image.position} title="Copy URL"
          onClick={() => act('Copy', [image])}><Copy size={15} aria-hidden="true" /></button>
        <button className={action} aria-label={'Open image ' + image.position + ' in new tab'} title="Open in new tab"
          onClick={() => act('Open', [image])}><ExternalLink size={15} aria-hidden="true" /></button>
        <button className={action} aria-expanded={expanded} aria-label={'Image details ' + image.position}
          title="Image details" onClick={() => setExpanded(!expanded)}>
          <ChevronDown className={expanded ? 'rotate-180' : ''} size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
    {expanded && <Details image={image} />}
  </li>
}
