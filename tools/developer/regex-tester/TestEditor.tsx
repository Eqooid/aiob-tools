import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { limits, type Match } from './regex'

const layout = 'absolute inset-0 m-0 block size-full resize-none overflow-auto border-0 p-3 font-mono text-[13px] leading-5 tracking-normal whitespace-pre-wrap [overflow-wrap:break-word] [tab-size:4] [font-variant-ligatures:none]'

function highlights(text: string, matches: Match[]) {
  const parts: ReactNode[] = []
  let cursor = 0
  const visible = matches.slice(0, limits.highlights)
  for (let i = 0; i < visible.length; i++) {
    const { start, end } = visible[i]!
    if (start === end) continue
    parts.push(text.slice(cursor, start))
    cursor = end
    // Keep adjacent matches in one text run, including surrogate halves matched without u.
    while (visible[i + 1]?.start === cursor) cursor = visible[++i]!.end
    parts.push(<mark key={start} className="bg-primary/20 text-transparent">{text.slice(start, cursor)}</mark>)
  }
  parts.push(text.slice(cursor))
  if (text.endsWith('\n')) parts.push('\n')
  return parts
}

export function TestEditor({ text, matches, invalid, update }: {
  text: string; matches?: Match[]; invalid: boolean; update: (text: string) => void
}) {
  const editor = useRef<HTMLTextAreaElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  function sync() {
    if (layer.current && editor.current) {
      layer.current.scrollTop = editor.current.scrollTop
      layer.current.scrollLeft = editor.current.scrollLeft
    }
  }
  useLayoutEffect(sync, [matches])
  return (
    <section className="flex min-h-0 min-w-0 flex-col">
      <div className="flex min-h-11 flex-wrap items-center gap-2 border-b px-3">
        <label htmlFor="regex-text" className="font-semibold">Test string</label>
        <span className="text-xs text-muted-foreground tabular-nums" title="UTF-16 code units">
          {text.length.toLocaleString('en')} {text.length === 1 ? 'character' : 'characters'}
        </span>
        <button disabled={!text} className="ml-auto h-7 text-xs enabled:hover:underline disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-primary"
          onClick={() => { update(''); editor.current?.focus() }}>Clear input</button>
      </div>
      <div className="relative min-h-0 flex-1">
        {!!matches?.length && <div aria-hidden="true" ref={layer}
          className={layout + ' pointer-events-none text-transparent [scrollbar-color:transparent_transparent]'}>
          {highlights(text, matches)}
        </div>}
        <textarea ref={editor} id="regex-text" className={layout + ' bg-transparent placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary'}
          spellCheck={false} autoCorrect="off" autoCapitalize="off" autoComplete="off" aria-invalid={invalid}
          aria-describedby="regex-status" placeholder="Enter text to test" onScroll={sync}
          value={text} onChange={event => update(event.target.value)} />
      </div>
    </section>
  )
}
