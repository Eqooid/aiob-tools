import { ArrowLeftRight, Copy, Trash2 } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useToolWorkspace } from '@/core/workspace'
import { QueryEditor } from './QueryEditor'
import { convert, swap, type Codec } from './url-codec'
import { generate, initial, parse, type UrlWorkspace } from './url-parser'

const focus = 'focus-visible:outline-2 focus-visible:outline-primary'
const technical = 'block w-full resize-y bg-surface px-3 py-2 font-mono text-[13px] leading-5 placeholder:text-muted-foreground focus-visible:-outline-offset-2 ' + focus

type EditorProps = {
  label: string
  text: string
  placeholder: string
  copy: (value: string) => void
  edit?: (value: string) => void
  clear?: () => void
  error?: string
  tall?: boolean
}

function Editor({ label, text, placeholder, copy, edit, clear, error, tall }: EditorProps) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const id = edit ? 'input' : 'output'
  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-md border">
      <div className="flex h-10 items-center gap-2 border-b px-3">
        <label htmlFor={id} className="mr-auto font-semibold">{label}</label>
        <Button variant="secondary" aria-label={'Copy ' + label} className="h-7 px-2 text-xs" disabled={!text} onClick={() => copy(text)}>
          <Copy size={14} aria-hidden="true" />Copy
        </Button>
        {clear && <button className={'flex h-7 items-center gap-1 px-1 text-xs hover:underline disabled:opacity-50 ' + focus}
          disabled={!text} onClick={() => { clear(); ref.current?.focus() }}>
          <Trash2 size={14} aria-hidden="true" />Clear
        </button>}
      </div>
      <textarea id={id} ref={ref} className={technical + (tall ? ' min-h-64 flex-1' : ' min-h-16')} rows={tall ? 12 : 2}
        placeholder={placeholder} value={text} onChange={e => edit?.(e.target.value)} readOnly={!edit}
        autoCapitalize="off" autoComplete="off" autoCorrect="off" spellCheck={false}
        aria-invalid={!!error} aria-describedby={error ? id + '-error' : undefined} />
      {error && <p role="alert" id={id + '-error'} className="border-t px-3 py-2 text-error">{error}</p>}
    </div>
  )
}

function UrlCodec({ codec, update, copy }: {
  codec: Codec; update: (value: Codec) => void; copy: EditorProps['copy']
}) {
  const { input, mode, result } = codec
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 [&_button]:h-8 [&_button]:px-3">
        <label className="flex items-center gap-2 font-medium">Mode
          <select className={'h-8 rounded-md border border-control-border bg-surface px-2 ' + focus} value={mode}
            onChange={e => update({ input, mode: e.target.value === 'Component' ? 'Component' : 'Full URI' })}>
            <option>Component</option><option>Full URI</option>
          </select>
        </label>
        {(['Encode', 'Decode'] as const).map(action =>
          <Button key={action} variant={action === 'Encode' ? 'primary' : 'secondary'} disabled={!input}
            onClick={() => update({ input, mode, result: convert(input, mode, action) })}>{action}</Button>)}
        <Button variant="secondary" disabled={!result?.ok} onClick={() => update(swap(codec))}>
          <ArrowLeftRight size={15} aria-hidden="true" />Swap
        </Button>
        <span className="text-muted-foreground">{mode === 'Component' ? 'For a single value. Plus signs stay literal on decode.' : 'Preserves URI separators such as /, ? and #.'}</span>
      </div>
      <div className="grid flex-1 gap-3 md:grid-cols-2">
        <Editor label="Input" tall text={input} placeholder="Enter text or a URI" copy={copy}
          error={result && !result.ok ? result.error : undefined}
          edit={input => update({ mode, input })} clear={() => {
            if (window.confirm('Clear the input and output?')) update({ mode, input: '' })
          }} />
        <Editor label="Output" tall text={result?.ok ? result.output : ''} placeholder="Converted output will appear here." copy={copy} />
      </div>
    </>
  )
}

export default function UrlParser() {
  const [state, setState] = useToolWorkspace('url-parser', initial)
  const { input, draft, view } = state
  const { source, error } = useMemo(() => parse(input), [input])
  const generated = useMemo(() => source && generate(source, draft ?? source.rows), [source, draft])
  const revision = useRef(0)
  const [feedback, setFeedback] = useState<'Copied' | 'Copy failed. Copy manually.'>()

  function update(change: Partial<UrlWorkspace>) {
    revision.current++
    setFeedback(undefined)
    setState(current => ({ ...current, ...change }))
  }

  async function copy(text: string) {
    const request = ++revision.current
    setFeedback(undefined)
    try {
      await navigator.clipboard.writeText(text)
      if (revision.current === request) setFeedback('Copied')
    } catch {
      if (revision.current === request) setFeedback('Copy failed. Copy manually.')
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-3 px-3 py-4 text-[13px] sm:px-6">
      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label="URL tools" className="inline-flex rounded-md border bg-surface p-0.5">
          {(['Parser & Editor', 'Encode / Decode'] as const).map(name => (
            <button key={name} aria-pressed={view === name} onClick={() => update({ view: name })}
              className={'h-8 rounded-sm px-3 font-medium text-muted-foreground hover:text-foreground aria-pressed:bg-primary/10 aria-pressed:text-primary ' + focus}>
              {name}
            </button>
          ))}
        </div>
        <p role="status" className={feedback === 'Copied' ? 'text-success' : 'text-error'}>{feedback}</p>
      </div>
      {view === 'Encode / Decode'
        ? <UrlCodec codec={state.codec} copy={copy} update={codec => update({ codec })} />
        : <>
          <Editor label="Original URL" placeholder="Paste an HTTP or HTTPS URL" text={input} copy={copy} error={error}
            edit={input => update({ input, draft: undefined })} clear={() => {
              if (window.confirm('Clear the original URL and all query edits?')) update({ input: '', draft: undefined })
            }} />
          {source && <>
            {source.credentials && <p role="status">The original and generated URLs include credentials. Copy full URLs with care.</p>}
            <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-6">
              <section className="min-w-0">
                <h2 className="flex h-10 items-center border-b font-semibold">Original components</h2>
                <dl className="divide-y">
                  {Object.entries(source.components).map(([name, value]) => (
                    <div key={name} className="flex min-h-9 items-center gap-2 py-0.5">
                      <dt className="w-22 shrink-0 text-muted-foreground">{name}</dt>
                      <dd className="flex min-w-0 flex-1 items-center gap-1">
                        <code className="max-h-20 min-w-0 flex-1 overflow-y-auto break-all whitespace-pre-wrap">{value || '—'}</code>
                        {value && <button className={'flex size-8 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-surface ' + focus}
                          aria-label={'Copy ' + name} onClick={() => copy(value)}><Copy size={15} aria-hidden="true" /></button>}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
              <QueryEditor rows={draft ?? source.rows} copy={copy} changed={generated?.output !== input}
                update={draft => update({ draft })} />
            </div>
          </>}
          <Editor label="Generated URL" text={generated?.output ?? ''} error={generated?.error}
            placeholder="Your URL with query edits will appear here." copy={copy} />
        </>}
    </div>
  )
}
