import { useMemo, useState } from 'react'
import { ExportMenu } from '../../../components/shared/ExportMenu'
import { Button } from '@/components/ui/button'
import { limits } from './extract-images'
import { defaults, filterImages, scoped, select, type Filters, type Results } from './images'
import { control, ImageFilters } from './ImageFilters'
import { ImageRow } from './ImageRow'
import { useImagePreviews } from './ImageThumbnail'
import type { Session } from './session'

export function ImageResults({ results, session, message, failed }: {
  results: Results; session: Session; message?: string; failed?: boolean
}) {
  const { images, unique, partial, skipped } = results
  const [grid, setGrid] = useState(false)
  const previews = useImagePreviews(results)
  const [filters, setFilters] = useState(defaults)
  const [ids, setIds] = useState(new Set<number>())
  const [count, setCount] = useState(limits.batch)
  const [scope, setScope] = useState('Filtered')
  const visible = useMemo(() => filterImages(images, filters), [images, filters])
  const total = visible.length
  const rows = scoped(images, visible, ids, scope)

  function selection(next: Set<number>) {
    session.resetAction()
    setIds(next)
    setScope(next.size ? 'Selected' : 'Filtered')
  }

  function toggle(id: number) {
    const next = new Set(ids)
    if (!next.delete(id)) next.add(id)
    selection(next)
  }

  function change(patch: Partial<Filters>) {
    const next = { ...filters, ...patch }
    selection(ids.size ? select(filterImages(images, next), ids) : ids)
    setFilters(next)
    setCount(limits.batch)
  }

  return <section aria-label="Extracted images"
    className="space-y-2 text-xs [&_input]:accent-primary [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-primary">
    <div role="status" className="space-y-1 text-muted-foreground">
      {partial && <p className="font-medium text-foreground">Extraction limit reached. Showing partial results.</p>}
      {!!skipped && <p>{skipped} unsupported, missing or oversized sources skipped.</p>}
      {images.some(image => image.truncated) && <p>Some metadata was truncated. See image details.</p>}
      {images.some(i => i.originalSrcStatus === 'omitted' || i.srcsetStatus === 'omitted') &&
        <p>Some source metadata was omitted for privacy.</p>}
      {images.some(i => i.originalSrcStatus === 'oversized' || i.srcsetStatus === 'oversized') &&
        <p>Some source metadata exceeded the size limit.</p>}
      {images.length ? <p>{images.length} {images.length === 1 ? 'image' : 'images'} · {unique} unique · {images.length - unique} {images.length - unique === 1 ? 'duplicate' : 'duplicates'}</p>
        : !partial && <p>{skipped ? 'No supported image URLs.' : 'No images found.'}</p>}
    </div>
    {!!images.length && <>
      <ImageFilters {...{ images, filters, change, grid, setGrid }} />
      <div className="space-y-1">
        <label className="flex w-fit items-center gap-1.5">
          <input type="checkbox" checked={!!previews.queue} aria-describedby="thumbnail-privacy"
            onChange={event => previews.toggle(event.target.checked)} />
          Show thumbnails
        </label>
        <p id="thumbnail-privacy" className="text-muted-foreground">Loading thumbnails may send requests to image hosts.</p>
      </div>
      <div className="sticky top-0 z-10 space-y-2 border-y bg-background py-2">
        <div className="flex flex-wrap items-center justify-between gap-1 px-1">
          <label className="flex items-center gap-2">
            <input type="checkbox" className="size-4" disabled={!total} checked={!!total && ids.size === total}
              ref={input => { if (input) input.indeterminate = !!ids.size && ids.size < total }}
              onChange={e => selection(e.target.checked ? select(visible) : new Set())} />
            Select all
          </label>
          <span role="status">{total} of {images.length}{!!ids.size && ' · ' + ids.size + ' selected'}</span>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-1.5">
          <select className={control} aria-label="Copy and export scope" value={scope}
            onChange={event => { session.resetAction(); setScope(event.target.value) }}>
            <option value="All">All ({images.length})</option>
            <option value="Filtered">Filtered ({total})</option>
            <option value="Selected" disabled={!ids.size}>Selected ({ids.size})</option>
          </select>
          <Button className="h-8 px-2 text-xs" variant="secondary" disabled={!rows.length}
            aria-label={'Copy ' + scope.toLowerCase()} onClick={() => session.act('Copy', rows)}>Copy</Button>
          <ExportMenu scope={scope} disabled={!rows.length} run={format => session.act(format, rows)} />
        </div>
        <p role="status" className={'empty:sr-only ' + (failed ? 'text-error' : 'text-success')}>{message}</p>
      </div>
      {!total ? <p role="status">No images match your filters.</p> :
        <p className="text-muted-foreground">Formats estimated from URLs. Opening a tab contacts the host.</p>}
      {total > count && <p className="text-muted-foreground">Showing {count} of {total} results</p>}
      <ol className={'text-[13px] [&_:focus]:scroll-mt-28 ' + (grid ? 'grid grid-cols-[repeat(auto-fill,minmax(min(132px,100%),1fr))] items-start gap-2' : '')}>
        {visible.slice(0, count).map(image => <ImageRow key={image.position} image={image} grid={grid} queue={previews.queue}
          checked={ids.has(image.position)} toggle={() => toggle(image.position)} act={session.act} />)}
      </ol>
      {count < total && <Button variant="secondary" className="w-full" onClick={() => setCount(count + limits.batch)}>
        Load more
      </Button>}
    </>}
  </section>
}
