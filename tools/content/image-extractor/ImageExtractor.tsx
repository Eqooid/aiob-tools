import { RefreshCw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { observeActiveTab, type PageState, type ReadyPage } from '@/core/active-tab'
import { changed, imageSession, type Observer, type State } from './session'
import { ImageResults } from './ImageResults'

const messages = {
  loading: 'Loading page information…',
  access: 'Page access required. Click the Aiob Tools toolbar icon on this tab, then refresh here. Some pages restrict access.',
  unavailable: 'Page unavailable. Switch to an accessible HTTP or HTTPS page.',
  error: 'Could not read the active tab. Refresh to try again.',
}

function Workspace({ page, observer, epoch }: { page: ReadyPage; observer: Observer; epoch: number }) {
  const [state, render] = useState<State>(epoch ? { message: changed } : {})
  const [session] = useState(() => imageSession(observer, page, epoch, render))
  const extract = useRef<HTMLButtonElement>(null)
  const { results, busy, failed, message } = state

  function clear() {
    if (results?.images.length && !window.confirm('Clear extracted images, filters and selection?')) return
    session.clear()
    extract.current?.focus()
  }

  return <>
    <div className="my-2 flex flex-wrap gap-2">
      <Button ref={extract} className="h-8 px-3" disabled={busy} onClick={session.extract}>
        {busy ? 'Extracting…' : results ? 'Refresh images' : 'Extract images'}
      </Button>
      {results && <Button className="h-8 px-3" variant="secondary" onClick={clear}>Clear</Button>}
    </div>
    {results ? <ImageResults results={results} session={session} message={message} failed={failed} />
      : <p role="status" className={failed ? 'text-error' : 'text-muted-foreground'}>
        {busy ? 'Reading image metadata…' : message ?? 'Extract image URLs and metadata from the active page.'}
      </p>}
  </>
}

export default function ImageExtractor() {
  const [context, setContext] = useState<{ page: PageState; epoch: number }>({ page: { kind: 'loading' }, epoch: 0 })
  const observer = useRef<ReturnType<typeof observeActiveTab>>(undefined)
  useEffect(() => {
    const active = observeActiveTab((page, epoch) => setContext({ page, epoch }))
    observer.current = active
    return active.stop
  }, [])
  const { page, epoch } = context
  return <div className="text-[13px]">
    <h1 className="sr-only">Image Extractor</h1>
    <div className="flex items-center justify-between gap-2">
      <h2 className="min-w-0 truncate font-semibold">{page.kind === 'ready' ? page.hostname : 'Active page'}</h2>
      <Button variant="secondary" className="size-8 shrink-0 px-0" aria-label="Refresh page information"
        title="Refresh page information" onClick={() => observer.current?.refresh(true)}>
        <RefreshCw size={15} aria-hidden="true" />
      </Button>
    </div>
    {page.kind === 'ready' ? <Workspace key={epoch} page={page} epoch={epoch} observer={observer.current!} />
      : <p role="status" className="mt-2 text-muted-foreground">{messages[page.kind]}</p>}
  </div>
}
