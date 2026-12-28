import { LayoutGrid, List, X } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { defaults, minimum, type Filters, type ImageRecord } from './images'

export const control = 'h-8 min-w-0 rounded-md border border-control-border bg-surface px-1 text-xs'

export function ImageFilters({ images, filters, change, grid, setGrid }: {
  images: ImageRecord[]; filters: Filters; change: (patch: Partial<Filters>) => void
  grid: boolean; setGrid: (value: boolean) => void
}) {
  const [open, setOpen] = useState(false)
  const search = useRef<HTMLInputElement>(null)
  const options = useMemo(() => ({
    host: [...new Set(images.map(image => image.hostname))].sort(),
    format: [...new Set(images.map(image => image.format))].sort(),
    orientation: ['Landscape', 'Portrait', 'Square', 'Unknown'],
  }), [images])
  const invalid = [filters.width, filters.height].some(value => Number.isNaN(minimum(value)))
  const active = [filters.host, filters.format, filters.orientation, filters.width, filters.height, filters.missing].filter(Boolean).length
  return <>
    <div className="flex gap-1">
      <div className="relative min-w-0 flex-1">
        <input ref={search} className={control + ' w-full pr-7 pl-2 placeholder:text-muted-foreground'}
          aria-label="Search images" placeholder="Search images" autoComplete="off" spellCheck={false}
          value={filters.query} onChange={event => change({ query: event.target.value })} />
        {filters.query && <button className="absolute top-0 right-0 grid size-8 place-items-center"
          aria-label="Clear search" onClick={() => { change({ query: '' }); search.current?.focus() }}>
          <X size={15} aria-hidden="true" />
        </button>}
      </div>
      {[List, LayoutGrid].map((Icon, i) => {
        const label = i ? 'Grid view' : 'List view'
        return <Button key={label} className="size-8 px-0" variant={grid === !!i ? 'primary' : 'secondary'}
          title={label} aria-label={label} aria-pressed={grid === !!i} onClick={() => setGrid(!!i)}>
          <Icon size={16} aria-hidden="true" />
        </Button>
      })}
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <Button className="h-7 px-2 text-xs" variant="secondary" aria-expanded={open} onClick={() => setOpen(!open)}>
        Filters{active > 0 && ' (' + active + ')'}
      </Button>
      <label className="flex items-center gap-1.5">
        <input type="checkbox" checked={filters.hide} onChange={e => change({ hide: e.target.checked })} />
        Hide duplicates
      </label>
      {Object.values(filters).some(Boolean) && <button className="ml-auto h-6 hover:underline"
        onClick={() => { change(defaults); search.current?.focus() }}>Clear filters</button>}
    </div>
    {open && <div className="grid grid-cols-2 items-end gap-2">
      {(['host', 'format', 'orientation'] as const).map(key => (
        <label key={key} className={key === 'host' ? 'col-span-2 min-w-0' : 'min-w-0'}>
          {{ host: 'Hostname', format: 'Estimated format', orientation: 'Orientation' }[key]}
          <select className={control + ' mt-1 w-full'} value={filters[key]} onChange={e => change({ [key]: e.target.value })}>
            <option value="">All</option>
            {options[key].map(value => <option key={value}>{value}</option>)}
          </select>
        </label>
      ))}
      {(['width', 'height'] as const).map(key => <label key={key}>
        Minimum {key}
        <input className={control + ' mt-1 w-full'} inputMode="numeric" autoComplete="off" value={filters[key]}
          aria-invalid={Number.isNaN(minimum(filters[key]))} onChange={e => change({ [key]: e.target.value })} />
      </label>)}
      <label className="col-span-2 flex items-center gap-2">
        <input type="checkbox" checked={filters.missing} onChange={e => change({ missing: e.target.checked })} />
        Missing alt
      </label>
    </div>}
    {invalid && <p role="alert" className="text-error">Enter a whole number from 0 to 9,007,199,254,740,991 or leave the dimension blank.</p>}
  </>
}
