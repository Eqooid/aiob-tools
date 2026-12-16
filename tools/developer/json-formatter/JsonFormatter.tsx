import { CheckCircle2, Copy, ListTree, Minimize2, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useToolWorkspace } from '@/core/workspace'
import { formatJson, minifyJson, validateJson } from '@/lib/json'

const editor = 'min-h-64 w-full flex-1 resize-none bg-surface p-4 font-mono text-[13px] leading-5 placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary'
const heading = 'flex h-11 items-center justify-between border-b px-4 text-[13px] font-semibold'

export default function JsonFormatter() {
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const [{ input, output }, setWorkspace] = useToolWorkspace('json-formatter', { input: '', output: '' })
  const [feedback, setFeedback] = useState<{ message: string; error: boolean }>()
  const revision = useRef(0)

  function edit(value: string) {
    revision.current++
    setWorkspace({ input: value, output: '' })
    setFeedback(undefined)
  }

  function process(action: 'Format' | 'Minify' | 'Validate') {
    revision.current++
    const result = action === 'Validate'
      ? { ...validateJson(input), output }
      : action === 'Format' ? formatJson(input) : minifyJson(input)

    if (!result.ok) {
      setWorkspace(current => ({ ...current, output: '' }))
      setFeedback({ message: result.error, error: true })
      return
    }
    if (action !== 'Validate') setWorkspace(current => ({ ...current, output: result.output }))
    const messages = { Format: 'JSON formatted', Minify: 'JSON minified', Validate: 'Valid JSON' }
    setFeedback({ message: messages[action], error: false })
  }

  async function copy() {
    const current = ++revision.current
    try {
      await navigator.clipboard.writeText(output)
      if (current === revision.current) setFeedback({ message: 'Copied', error: false })
    } catch {
      if (current === revision.current) {
        setFeedback({ message: 'Copy failed. Select and copy the output manually.', error: true })
      }
    }
  }

  function clear() {
    if (input && !window.confirm('Clear the JSON input and output?')) return
    edit('')
    inputRef.current?.focus()
  }

  return (
    <div className="flex flex-1 flex-col px-3 pb-3 sm:px-6 sm:pb-5">
      <div className="flex flex-wrap items-center gap-2 py-3 [&_button]:h-8 [&_button]:px-3">
        <Button onClick={() => process('Format')}>
          <ListTree aria-hidden="true" size={16} /> Format
        </Button>
        <Button variant="secondary" onClick={() => process('Minify')}>
          <Minimize2 aria-hidden="true" size={16} className="hidden sm:block" /> Minify
        </Button>
        <Button variant="secondary" onClick={() => process('Validate')}>
          <CheckCircle2 aria-hidden="true" size={16} className="hidden sm:block" /> Validate
        </Button>
        <p role="status" className="order-last w-full text-[13px] empty:sr-only md:order-none md:w-auto md:flex-1 md:px-2">
          {feedback && <span className={feedback.error ? 'text-error' : 'text-success'}>{feedback.message}</span>}
        </p>
        <Button variant="secondary" className="ml-auto" onClick={clear}>
          <Trash2 aria-hidden="true" size={16} className="hidden sm:block" /> Clear
        </Button>
      </div>
      <div className="grid flex-1 grid-rows-2 overflow-hidden rounded-md border md:grid-cols-2 md:grid-rows-1">
        <div className="flex min-w-0 flex-col border-b md:border-r md:border-b-0">
          <label htmlFor="input" className={heading}>Input</label>
          <textarea
            id="input"
            ref={inputRef}
            className={editor}
            value={input}
            placeholder="Paste or type JSON here."
            onChange={event => edit(event.target.value)}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            wrap="soft"
          />
        </div>
        <div className="flex min-w-0 flex-col">
          <div className={heading}>
            <label htmlFor="output">Output</label>
            <Button
              variant="secondary"
              className="h-8 px-2 text-xs"
              disabled={!output}
              onClick={copy}
            >
              <Copy aria-hidden="true" size={16} /> Copy Output
            </Button>
          </div>
          <textarea
            id="output"
            className={editor}
            value={output}
            placeholder="Processed JSON will appear here."
            readOnly
            spellCheck={false}
            wrap="soft"
          />
        </div>
      </div>
    </div>
  )
}
