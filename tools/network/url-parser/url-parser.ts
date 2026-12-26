import type { Codec } from './url-codec'

type Field = { raw: string; text: string; malformed: boolean }
export type Parameter = {
  id: number
  key: string
  value: string
  original?: { key: Field; value: Field; equals: boolean }
}

export type UrlWorkspace = {
  view: 'Parser & Editor' | 'Encode / Decode'
  input: string
  draft?: Parameter[]
  codec: Codec
}

export const initial: UrlWorkspace = {
  view: 'Parser & Editor', input: '', codec: { mode: 'Component', input: '' },
}

function decode(raw: string): Field {
  try {
    return { raw, text: decodeURIComponent(raw.replaceAll('+', ' ')), malformed: false }
  } catch {
    return { raw, text: raw, malformed: true }
  }
}

function parameter(segment: string, id: number): Parameter {
  const at = segment.indexOf('=')
  const key = decode(at < 0 ? segment : segment.slice(0, at))
  const value = decode(at < 0 ? '' : segment.slice(at + 1))
  return { id, key: key.text, value: value.text, original: { key, value, equals: at >= 0 } }
}

const invalid = 'Enter a valid URL.'

export function parse(input: string) {
  const raw = input.trim()
  if (!raw) return { error: '' }
  if (!/^https?:\/\//i.test(raw)) {
    const unsupported = /^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^https?:/i.test(raw)
    return { error: unsupported ? 'Only HTTP and HTTPS URLs are supported.' : 'Enter an absolute URL starting with http:// or https://' }
  }

  // Reject ambiguous authority repairs before relying on URL for host, port and IPv6 validation.
  const authority = raw.slice(raw.indexOf('//') + 2).split(/[/?#]/, 1)[0]!
  if (!authority || /[\s\\]/.test(authority) || authority.endsWith(':') ||
    authority.indexOf('@') !== authority.lastIndexOf('@') || /[\u0000-\u001f\u007f]/.test(raw) ||
    !raw.isWellFormed()) return { error: invalid }
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return { error: invalid }
  }

  // Keep source boundaries independent of the normalized properties, including empty ? and #.
  const hash = input.indexOf('#')
  const end = hash < 0 ? input.trimEnd().length : hash
  const head = input.slice(0, end)
  const start = head.indexOf('?')
  const segments = start < 0 ? [] : head.slice(start + 1).split('&')
  const rows = segments.flatMap((part, id) => part ? [parameter(part, id)] : [])
  return {
    source: {
      input, prefix: start < 0 ? head : head.slice(0, start), suffix: input.slice(end), segments, rows,
      credentials: !!(url.username || url.password),
      components: {
        Protocol: url.protocol, Origin: url.origin, Host: url.host, Hostname: url.hostname, Port: url.port,
        Pathname: url.pathname, 'Query String': url.search, Fragment: url.hash,
      },
    },
  }
}

export type Source = NonNullable<ReturnType<typeof parse>['source']>

export function add(rows: Parameter[]): Parameter[] {
  return [...rows, { id: (rows.at(-1)?.id ?? -1) + 1, key: '', value: '' }]
}

export function textareaText(text: string) {
  return text.replace(/\r\n?/g, '\n')
}

// Keep the decoded draft suitable for both form encoding and Copy value.
function editedText(text: string, original?: Field) {
  const logical = textareaText(text)
  if (!original || original.malformed || !original.text.includes('\r')) return logical
  // Reverting a mixed field must recover its exact sequence of line breaks.
  if (logical === textareaText(original.text)) return original.text

  let convention: string | undefined
  for (const [newline] of original.text.matchAll(/\r\n|[\r\n]/g)) {
    if (convention && convention !== newline) return logical
    convention = newline
  }
  return logical.replaceAll('\n', convention ?? '\n')
}

export function edit(rows: Parameter[], id: number, field: 'key' | 'value', text: string) {
  return rows.map(row => row.id === id ? { ...row, [field]: editedText(text, row.original?.[field]) } : row)
}

export function remove(rows: Parameter[], id: number) {
  return rows.filter(row => row.id !== id)
}

function encode(text: string, original?: Field) {
  if (original?.text === text) return original.raw
  return new URLSearchParams([['', text]]).toString().slice(1)
}

function serialize({ key, value, original }: Parameter) {
  const name = encode(key, original?.key)
  if (original && !original.equals && !value && name) return name
  return name + '=' + encode(value, original?.value)
}

export function generate(source: Source, rows: Parameter[]) {
  if (rows === source.rows || (rows.length === source.rows.length && rows.every((row, index) =>
    row.original && row.id === source.rows[index]?.id && row.key === row.original.key.text && row.value === row.original.value.text
  ))) return { output: source.input }
  const parts: string[] = []
  let cursor = 0
  let count = 0
  // Original IDs are segment offsets. Preserve empty separators but skip deleted rows.
  function gaps(until: number) {
    while (cursor < until) {
      if (!source.segments[cursor]) parts.push('')
      cursor++
    }
  }
  for (const row of rows) {
    if (!row.original && !row.key && !row.value) continue
    if (!row.key.isWellFormed() || !row.value.isWellFormed()) {
      return { error: 'A query parameter contains invalid Unicode characters.' }
    }
    if (row.original) {
      gaps(row.id)
      cursor = row.id + 1
    } else if (source.rows.length) {
      gaps(source.segments.length)
    }
    parts.push(serialize(row))
    count++
  }
  if (!count && !source.rows.length) return { output: source.input }
  if (source.rows.length) gaps(source.segments.length)
  return { output: source.prefix + (count ? '?' + parts.join('&') : '') + source.suffix }
}
