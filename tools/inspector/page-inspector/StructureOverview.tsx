import type { ReactNode } from 'react'
import type { Structure } from './types'

function countLabel(value: number, partial: boolean) {
  if (!partial) return value
  return value === 0 ? '0 seen' : `At least ${value}`
}

function Section({ title, total, partial, rows, children, hasControls }: {
  title: string
  total: number
  partial: boolean
  rows: Record<string, number | string>
  children?: ReactNode
  hasControls?: boolean
}) {
  return (
    <details className="border-t tabular-nums">
      <summary className="cursor-pointer py-2 font-semibold focus-visible:outline-2 focus-visible:outline-primary">
        {title}
        <span className="float-right ml-2 font-medium">{countLabel(total, partial)}</span>
      </summary>
      <div className="pb-3 text-[13px]">
        {!total && !partial && !hasControls ? (
          <p className="text-muted-foreground">No {title.toLowerCase()} found.</p>
        ) : (
          <>
            <dl className="space-y-1">
              {Object.entries(rows).map(([label, value]) => (
                <div key={label} className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="shrink-0">{typeof value === 'number' ? countLabel(value, partial) : value}</dd>
                </div>
              ))}
            </dl>
            {children}
          </>
        )}
      </div>
    </details>
  )
}

export function StructureOverview({ structure }: { structure: Structure }) {
  const { headings, links, images, forms, iframes, limits } = structure
  const { counts, outline, observations } = headings
  const partial = limits.traversalIncomplete
  return (
    <>
      {partial && (
        <p role="status" className="border-t py-2 text-[13px]">
          Page structure scan incomplete. Counts are lower bounds.
        </p>
      )}
      <Section title="Headings" total={headings.total} partial={partial} rows={{
        H1: counts.h1, H2: counts.h2, H3: counts.h3, H4: counts.h4, H5: counts.h5, H6: counts.h6,
        'Empty headings': countLabel(observations.empty, partial || limits.emptyCountIncomplete),
        'Skipped levels': observations.skippedLevels,
      }}>
        <div className="mt-2 space-y-1 text-muted-foreground empty:hidden">
          {!partial && counts.h1 === 0 && <p>No H1 found.</p>}
          {counts.h1 > 1 && <p>Multiple H1 headings.</p>}
          {limits.outlineTruncated && <p>Showing the first {outline.length} headings.</p>}
          {limits.headingTextTruncated && <p>Some heading text was truncated.</p>}
        </div>
        {outline.length > 0 && (
          <ol aria-label="Heading outline" className="mt-2 space-y-1 border-t pt-2">
            {outline.map(({ level, text, truncated }, index) => (
              <li key={index} className="flex gap-2" style={{ paddingLeft: Math.min(level - 1, 4) * 8 }}>
                <span className="shrink-0 font-mono text-muted-foreground">H{level}</span>
                {text || truncated ? <span className="min-w-0 wrap-anywhere" dir="auto">{text}{truncated && '…'}</span>
                  : <span className="italic text-muted-foreground">Empty</span>}
              </li>
            ))}
          </ol>
        )}
      </Section>
      <Section title="Links" total={links.total} partial={partial} rows={{
        Internal: links.internal, External: links.external, 'Fragment only': links.fragment,
        Email: links.email, Telephone: links.telephone, Other: links.other,
        'Unique HTTP(S) destinations': countLabel(links.uniqueDestinations, limits.uniqueDestinationsIncomplete),
        'New tab': links.newTab, Nofollow: links.nofollow,
      }} />
      <Section title="Images" total={images.total} partial={partial} rows={{
        'With alt text': images.withAlt, 'Missing alt': images.missingAlt, 'Empty alt': images.emptyAlt,
        'Lazy loading': images.lazy, 'Width and height declared': images.withDimensions,
        'Missing or invalid dimensions': images.withoutDimensions,
      }} />
      <Section title="Forms" total={forms.total} partial={partial}
        hasControls={!!(forms.inputs || forms.textareas || forms.selects)} rows={{
          GET: forms.get, POST: forms.post, 'Other methods': forms.other, Inputs: forms.inputs,
          Textareas: forms.textareas, Selects: forms.selects, 'Password inputs': forms.passwordInputs,
          'File inputs': forms.fileInputs,
        }} />
      <Section title="Iframes" total={iframes.total} partial={partial} rows={{
        'Same-origin source': iframes.sameOrigin, 'Cross-origin source': iframes.crossOrigin,
        'Other or unspecified source': iframes.other, Sandboxed: iframes.sandboxed,
        'Missing or empty title': iframes.missingTitle,
      }} />
    </>
  )
}
