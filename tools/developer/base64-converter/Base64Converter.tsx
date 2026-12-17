import { ArrowLeftRight, Copy, Trash2 } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useToolWorkspace } from '@/core/workspace'
import { byteLength, decode, encode, formatSize, initialWorkspace, swap } from './base64'

const editor = 'min-h-64 w-full flex-1 resize-none bg-surface p-4 font-mono text-[13px] leading-5 placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary'
const heading = 'flex h-11 items-center gap-2 border-b px-3 sm:px-4 text-[13px] font-semibold'
const focus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'

function Size({ text }: { text: string }) {
  const size = useMemo(() => formatSize(byteLength(text)), [text])
  return <span className="text-xs font-normal tabular-nums text-muted-foreground">{size}</span>
}

export default function Base64Converter() {
  const [state, setWorkspace] = useToolWorkspace('base64-converter', initialWorkspace)
  const { input, variant, padding, result } = state
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const revision = useRef(0)
  const [feedback, setFeedback] = useState<{ message: string; error: boolean }>()

  function resetFeedback() {
    revision.current++
    setFeedback(undefined)
  }

  function edit(value: string) {
    resetFeedback()
    setWorkspace({ input: value, variant, padding })
  }

  function swapEditors() {
    resetFeedback()
    setWorkspace(swap)
  }

  function changePadding(checked: boolean) {
    resetFeedback()
    setWorkspace({
      input,
      variant,
      padding: checked,
      result: result?.kind === 'encoded' ? undefined : result,
    })
  }

  function convert(kind: 'encoded' | 'decoded') {
    revision.current++
    const conversion = kind === 'encoded' ? encode(input, variant, padding) : decode(input, variant)
    if (!conversion.ok) {
      setWorkspace({ input, variant, padding })
      setFeedback({ message: conversion.error, error: true })
      return
    }
    setWorkspace({ ...state, result: { kind, output: conversion.output } })
    setFeedback({ message: kind === 'encoded' ? 'Encoded' : 'Decoded', error: false })
  }

  async function copy() {
    if (!result) return
    const current = ++revision.current
    try {
      await navigator.clipboard.writeText(result.output)
      if (current === revision.current) setFeedback({ message: 'Copied', error: false })
    } catch {
      if (current === revision.current) {
        setFeedback({ message: 'Copy failed. Select and copy the output manually.', error: true })
      }
    }
  }

  function clear() {
    if ((input || result) && !window.confirm('Clear the Base64 input and output?')) return
    edit('')
    inputRef.current?.focus()
  }

  return (
    <div className="flex flex-1 flex-col px-3 pb-3 sm:px-6 sm:pb-5">
      <div className="flex flex-wrap items-center gap-2 py-3 [&_button]:h-8 [&_button]:px-3">
        <Button onClick={() => convert('encoded')}>Encode</Button>
        <Button variant="secondary" onClick={() => convert('decoded')}>Decode</Button>
        <Button variant="secondary" disabled={!result} onClick={swapEditors}>
          <ArrowLeftRight size={16} className="hidden sm:block" aria-hidden="true" /> Swap
        </Button>
        <div className="order-last flex flex-wrap items-center gap-3 md:order-none md:ml-2 md:border-l md:pl-4">
          <select
            aria-label="Variant"
            className={'h-8 cursor-pointer rounded-md border border-control-border bg-surface px-2 font-medium ' + focus}
            value={variant}
            onChange={event => {
              resetFeedback()
              const next = event.target.value === 'base64url' ? 'base64url' : 'base64'
              setWorkspace({ input, variant: next, padding: next === 'base64' })
            }}
          >
            <option value="base64">Base64</option>
            <option value="base64url">Base64URL</option>
          </select>
          <label className="flex h-8 cursor-pointer items-center gap-2 text-[13px]">
            <input
              type="checkbox"
              className={'size-4 cursor-pointer accent-primary ' + focus}
              checked={padding}
              onChange={event => changePadding(event.target.checked)}
            />
            Include padding on encode
          </label>
        </div>
        <p role="status" className="order-last w-full text-[13px] empty:sr-only lg:order-none lg:w-auto lg:flex-1 lg:px-2">
          {feedback && <span className={feedback.error ? 'text-error' : 'text-success'}>{feedback.message}</span>}
        </p>
        <Button variant="secondary" className="ml-auto" onClick={clear}>
          <Trash2 size={16} className="hidden sm:block" aria-hidden="true" /> Clear
        </Button>
      </div>
      <div className="grid flex-1 grid-rows-2 overflow-hidden rounded-md border md:grid-cols-2 md:grid-rows-1">
        <div className="flex min-w-0 flex-col border-b md:border-r md:border-b-0">
          <div className={heading}>
            <label htmlFor="input">Input</label>
            <Size text={input} />
          </div>
          <textarea
            id="input"
            ref={inputRef}
            className={editor}
            value={input}
            placeholder="Enter text or encoded data."
            onChange={event => edit(event.target.value)}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
          />
        </div>
        <div className="flex min-w-0 flex-col">
          <div className={heading}>
            <label htmlFor="output">Output</label>
            <Size text={result?.output ?? ''} />
            <Button variant="secondary" className="ml-auto h-8 px-2 text-xs" disabled={!result} onClick={copy}>
              <Copy size={16} aria-hidden="true" /> Copy Output
            </Button>
          </div>
          <textarea
            id="output"
            className={editor}
            value={result?.output ?? ''}
            placeholder="Converted output will appear here."
            readOnly
            autoComplete="off"
            spellCheck={false}
          />
        </div>
      </div>
    </div>
  )
}
