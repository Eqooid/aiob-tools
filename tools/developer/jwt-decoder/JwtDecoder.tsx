import { Copy, KeyRound, Trash2, TriangleAlert } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useToolWorkspace } from '@/core/workspace'
import { decodeJwt, type DecodedJwt } from './jwt'

const editor = 'block w-full resize-y bg-surface p-3 font-mono text-[13px] leading-5 placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary'
const heading = 'flex h-11 items-center justify-between border-b px-3 text-[13px] font-semibold'

function Claims({ decoded }: { decoded: DecodedJwt }) {
  return (
    <section className="overflow-hidden rounded-md border">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-2 border-b px-3 py-2">
        <h2 className="text-[13px] font-semibold">Registered claims</h2>
        <span className="text-xs text-muted-foreground">As of {decoded.evaluatedAt}</span>
      </div>
      <dl className="max-h-[55vh] divide-y overflow-auto bg-surface text-[13px]">
        {decoded.claims.map(row => (
          <div key={row.key} className="grid grid-cols-[7rem_1fr] gap-2 px-3 py-2">
            <dt className="font-medium">
              {row.label} <code className="text-xs text-muted-foreground">{row.key}</code>
            </dt>
            <dd className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]">
              <span className={row.warning ? 'font-medium text-error' : undefined}>{row.text}</span>
              {row.utc && (
                <div className="text-xs text-muted-foreground">
                  <div>Local · {row.local}</div>
                  <div>UTC · {row.utc}</div>
                </div>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export default function JwtDecoder() {
  const [{ input, decoded }, setWorkspace] = useToolWorkspace('jwt-decoder', { input: '' })
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const revision = useRef(0)
  const [feedback, setFeedback] = useState<{ text: string; error: boolean }>()

  function edit(value: string) {
    revision.current++
    setWorkspace({ input: value })
    setFeedback(undefined)
  }

  function decode() {
    revision.current++
    const result = decodeJwt(input)
    if (result.ok) {
      setWorkspace({ input, decoded: result.decoded })
      setFeedback(undefined)
    } else {
      setWorkspace({ input })
      setFeedback({ text: result.error, error: true })
    }
  }

  async function copy(part: 'header' | 'payload') {
    if (!decoded) return
    const current = ++revision.current
    try {
      await navigator.clipboard.writeText(decoded[part])
      if (current === revision.current) setFeedback({ text: 'Copied ' + part + '.', error: false })
    } catch {
      if (current === revision.current) {
        setFeedback({ text: 'Could not copy the ' + part + '. Select and copy it manually.', error: true })
      }
    }
  }

  function clear() {
    if (input && !window.confirm('Clear the token and decoded results?')) return
    edit('')
    inputRef.current?.focus()
  }

  return (
    <div className="min-w-0 px-3 pb-5 sm:px-6">
      <div className="flex flex-wrap items-center gap-2 py-3">
        <Button className="h-8 px-3" onClick={decode}>
          <KeyRound size={16} aria-hidden="true" /> Decode
        </Button>
        <p role="status" className="order-last w-full text-[13px] empty:sr-only sm:order-none sm:w-auto sm:flex-1 sm:px-2">
          {!decoded && feedback && <span className="text-error">{feedback.text}</span>}
        </p>
        <Button className="ml-auto h-8 px-3" variant="secondary" onClick={clear}>
          <Trash2 size={16} aria-hidden="true" /> Clear
        </Button>
      </div>
      <div className="overflow-hidden rounded-md border">
        <label htmlFor="token" className={heading}>Encoded token</label>
        <textarea
          id="token"
          ref={inputRef}
          className={editor}
          rows={4}
          placeholder="Paste a JWT or Bearer token."
          value={input}
          onChange={event => edit(event.target.value)}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
        />
      </div>
      {decoded && (
        <>
          <div className="sticky top-0 z-10 flex flex-wrap items-center gap-x-4 bg-background py-3 text-[13px]">
            <p role="status" className="flex items-center gap-2">
              <TriangleAlert size={16} aria-hidden="true" className="shrink-0" />
              <span>
                {decoded.unsecured && <strong>Unsecured token. </strong>}
                Signature not verified. Decoded claims are untrusted.
              </span>
            </p>
            <p role="status" className={feedback?.error ? 'text-error' : undefined}>{feedback?.text}</p>
          </div>
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
            <div className="min-w-0 overflow-hidden rounded-md border">
              {(['header', 'payload'] as const).map(part => {
                const label = part === 'header' ? 'Header' : 'Payload'
                return (
                  <section key={part} className="last:border-t">
                    <div className={heading}>
                      <label htmlFor={part}>{label}</label>
                      <Button variant="secondary" className="h-8 px-2 text-xs" onClick={() => copy(part)}>
                        <Copy aria-hidden="true" size={16} /> Copy {label}
                      </Button>
                    </div>
                    <textarea
                      id={part}
                      rows={part === 'header' ? 4 : 12}
                      className={editor + (part === 'header'
                        ? ' field-sizing-content min-h-24 max-h-48'
                        : ' field-sizing-content min-h-36 max-h-[55vh]')}
                      value={decoded[part]}
                      readOnly
                      spellCheck={false}
                      autoComplete="off"
                    />
                  </section>
                )
              })}
            </div>
            <div className="min-w-0 space-y-4">
              <Claims decoded={decoded} />
              <section className="overflow-hidden rounded-md border">
                <h2 className={heading}>Encoded signature</h2>
                <pre tabIndex={0} className="max-h-32 overflow-auto whitespace-pre-wrap break-all bg-surface p-3 font-mono text-[13px] focus-visible:outline-primary">
                  {decoded.signature || 'No signature. Unsecured token.'}
                </pre>
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
