export type Mode = 'Component' | 'Full URI'
type Result = { ok: true; output: string } | { ok: false; error: string }
export type Codec = { mode: Mode; input: string; result?: Result }

export function convert(input: string, mode: Mode, operation: 'Encode' | 'Decode'): Result {
  if (!input.isWellFormed()) return { ok: false, error: 'The input contains invalid Unicode characters.' }
  const component = mode === 'Component'
  try {
    const output = operation === 'Encode'
      ? (component ? encodeURIComponent(input) : encodeURI(input))
      : (component ? decodeURIComponent(input) : decodeURI(input))
    return { ok: true, output }
  } catch {
    return { ok: false, error: 'Invalid percent-encoded input.' }
  }
}

export function swap(codec: Codec): Codec {
  if (!codec.result?.ok) return codec
  return { mode: codec.mode, input: codec.result.output, result: { ok: true, output: codec.input } }
}
