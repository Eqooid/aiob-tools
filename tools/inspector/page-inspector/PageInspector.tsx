import { Copy, RefreshCw, ScanSearch } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { observeActiveTab, type PageState, type ReadyPage } from '@/core/active-tab'
import { inspectionSession, type InspectionState } from './page-inspector'
import { fields, type PageInspection } from './types'
import { StructureOverview } from './StructureOverview'

const messages = {
  loading: ['Loading page information…', ''],
  access: ['Page access required', 'Click the Aiob Tools toolbar icon on this tab, then refresh here. Some pages restrict access.'],
  unavailable: ['Page unavailable', 'Switch to an accessible HTTP or HTTPS page.'],
  error: ['Could not read the current tab.', 'Refresh to try again.'],
}

const summary = 'cursor-pointer py-2 font-semibold focus-visible:outline-2 focus-visible:outline-primary'
const list = 'space-y-2 pb-3 [&_dt]:text-xs [&_dt]:text-muted-foreground [&_dd]:mt-0.5'
const mono = 'font-mono text-[13px]'
const labels: Record<string, string> = {
  description: 'Description', keywords: 'Keywords', author: 'Author', canonical: 'Canonical URL',
  robots: 'Robots', googlebot: 'Googlebot', viewport: 'Viewport', 'theme-color': 'Theme color',
  generator: 'Generator', icon: 'Favicon URL', url: 'og:image', alt: 'og:image:alt',
  width: 'Declared width', height: 'Declared height',
}

const order = [...Object.keys(labels), ...fields.openGraph, ...fields.twitter]

function Values({ data, empty }: { data: Record<string, string>; empty?: string }) {
  const entries = Object.entries(data).filter(([, value]) => value)
    .sort(([a], [b]) => order.indexOf(a) - order.indexOf(b))
  if (!entries.length) return <p className="pb-3 text-muted-foreground">{empty}</p>
  return (
    <dl className={list}>
      {entries.map(([key, value]) => (
        <div key={key}>
          <dt className={key.includes(':') ? 'font-mono' : ''}>
            {labels[key] ?? key}
            {key === 'description' && ` · ${Array.from(value).length} characters`}
          </dt>
          <dd dir="auto" className={['canonical', 'icon', 'url', 'og:url', 'twitter:image'].includes(key) ? mono : 'whitespace-pre-wrap'}>
            {value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function Metadata({ snapshot }: { snapshot: PageInspection }) {
  const { images, ...graph } = snapshot.social.openGraph
  return (
    <>
      <details open className="border-t">
        <summary className={summary}>Metadata</summary>
        <Values data={snapshot.metadata} empty="No standard metadata found." />
      </details>
      <details className="border-t">
        <summary className={summary}>Social Metadata</summary>
        <h2 className="mb-2 font-medium">Open Graph</h2>
        {(Object.keys(graph).length > 0 || !images.length) &&
          <Values data={graph} empty="No Open Graph metadata found." />}
        {images.map((image, index) => (
          <div key={index}>
            <h3 className="mb-1 text-[13px] font-medium">Image {index + 1}</h3>
            <Values data={image} />
          </div>
        ))}
        <h2 className="mb-2 border-t pt-2 font-medium">Twitter Card</h2>
        <Values data={snapshot.social.twitter} empty="No Twitter Card metadata found." />
      </details>
    </>
  )
}

type Observer = ReturnType<typeof observeActiveTab>

function Page({ page, observer, epoch, restoreFocus }: {
  page: ReadyPage
  observer: Observer
  epoch: number
  restoreFocus: () => void
}) {
  const [state, setState] = useState<InspectionState>({})
  const [session] = useState(() => inspectionSession(observer, page, epoch, setState))
  const container = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => () => {
    if (container.current?.contains(document.activeElement)) restoreFocus()
  }, [restoreFocus])
  const { snapshot, busy, message, failed } = state
  const overview = snapshot?.overview
  const title = overview ? overview.title : page.title

  return (
    <div ref={container} className="wrap-anywhere">
      <div className="mb-2 flex flex-wrap gap-2">
        <Button className="h-8 px-3 aria-disabled:opacity-60" aria-disabled={!!busy} onClick={session.inspect}>
          <ScanSearch size={16} aria-hidden="true" />
          {busy === 'inspect' ? 'Inspecting…' : snapshot ? 'Inspect Again' : 'Inspect Page'}
        </Button>
        {snapshot && (
          <Button variant="secondary" className="h-8 px-3" aria-disabled={!!busy} onClick={session.copy}>
            <Copy size={16} aria-hidden="true" />Copy JSON
          </Button>
        )}
      </div>
      <p role="status" className={failed ? 'mb-2 text-[13px] text-error' : 'text-xs text-success empty:sr-only'}>
        {busy === 'inspect' ? 'Inspecting page…' : message}
      </p>
      {snapshot?.truncated && <p className="my-1 text-xs">Some metadata was truncated.</p>}
      {snapshot?.omittedUrls && <p className="my-1 text-xs">Invalid or unsupported URLs were omitted.</p>}
      <details open className="mt-2 border-t">
        <summary className={summary}>Overview</summary>
        <dl className={list}>
          <div>
            <dt>Title{overview && ` · ${Array.from(overview.title).length} characters`}</dt>
            <dd dir="auto" className="font-medium">{title || 'No title'}</dd>
          </div>
          <div><dt>Hostname</dt><dd className={mono}>{page.hostname}</dd></div>
          <div>
            <dt className="flex items-center justify-between">
              URL
              <Button variant="secondary" className="h-8 px-2 text-xs text-foreground" onClick={observer.copyUrl}>
                <Copy size={16} aria-hidden="true" />Copy URL
              </Button>
            </dt>
            <dd className={mono}>
              {page.url}
              <p role="status" className="mt-1 font-sans text-xs empty:sr-only">
                {page.copied === true && <span className="text-success">URL copied.</span>}
                {page.copied === false && <span className="text-error">Could not copy URL.</span>}
              </p>
            </dd>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><dt>Protocol</dt><dd>{page.protocol}</dd></div>
            <div><dt>Status</dt><dd>{page.status ?? 'Unknown'}</dd></div>
            {overview && <>
              <div><dt>Language</dt><dd>{overview.language || 'Not specified'}</dd></div>
              <div><dt>Charset</dt><dd>{overview.charset || 'Not specified'}</dd></div>
              <div><dt>Doctype</dt><dd>{overview.doctype || 'Not specified'}</dd></div>
            </>}
          </div>
        </dl>
      </details>
      {snapshot && <Metadata snapshot={snapshot} />}
      {snapshot && <StructureOverview structure={snapshot.structure} />}
    </div>
  )
}

export default function PageInspector() {
  const [context, setContext] = useState<{ page: PageState; epoch: number }>({ page: { kind: 'loading' }, epoch: 0 })
  const observer = useRef<Observer | null>(null)
  const refresh = useRef<HTMLButtonElement>(null)
  const [restoreFocus] = useState(() => () => refresh.current?.focus({ preventScroll: true }))
  useEffect(() => {
    const active = observeActiveTab((page, epoch) => setContext({ page, epoch }))
    observer.current = active
    return () => active.stop()
  }, [])

  const { page, epoch } = context
  return (
    <>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h1 className="sr-only">Page Inspector</h1>
        <span className="min-w-0 truncate text-[13px] font-semibold">{page.kind === 'ready' ? page.hostname : 'Active page'}</span>
        <Button ref={refresh} variant="secondary" className="size-8 shrink-0 px-0" aria-label="Refresh page information"
          title="Refresh page information" onClick={() => observer.current?.refresh(true)}>
          <RefreshCw size={16} aria-hidden="true" />
        </Button>
      </div>
      {page.kind === 'ready' ? (
        <Page key={epoch} page={page} observer={observer.current!} epoch={epoch} restoreFocus={restoreFocus} />
      ) : (
        <div className="space-y-1" role={page.kind === 'loading' ? undefined : 'status'}>
          <p className="font-medium">{messages[page.kind][0]}</p>
          <p className="text-[13px] text-muted-foreground">{messages[page.kind][1]}</p>
        </div>
      )}
    </>
  )
}
