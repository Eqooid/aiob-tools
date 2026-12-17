import { decodeBase64Text, isCanonicalBase64, type Base64Variant } from '../../../lib/base64'

export type Base64Workspace = {
  input: string
  variant: Base64Variant
  padding: boolean
  result?: { output: string; kind: 'encoded' | 'decoded' | 'swapped' }
}

export const initialWorkspace: Base64Workspace = { input: '', variant: 'base64', padding: true }

export function swap(state: Base64Workspace): Base64Workspace {
  if (!state.result) return state
  return { ...state, input: state.result.output, result: { output: state.input, kind: 'swapped' } }
}

type Conversion = { ok: true; output: string } | { ok: false; error: string }

export function encode(input: string, variant: Base64Variant, padding: boolean): Conversion {
  if (!input) return { ok: false, error: 'Enter text to encode.' }
  if (!input.isWellFormed()) return { ok: false, error: 'Input contains an unpaired Unicode surrogate.' }

  try {
    const bytes = new TextEncoder().encode(input)
    // Whole three-byte groups keep padding confined to the final chunk.
    const chunkSize = 3 * 1024
    const chunks: string[] = []
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const chunk = bytes.subarray(i, i + chunkSize)
      chunks.push(btoa(String.fromCharCode(...chunk)))
    }
    let output = chunks.join('')
    if (!padding) output = output.replace(/={1,2}$/, '')
    if (variant === 'base64url') output = output.replaceAll('+', '-').replaceAll('/', '_')
    return { ok: true, output }
  } catch {
    return { ok: false, error: 'Could not encode this text. Try a smaller input.' }
  }
}

export function decode(input: string, variant: Base64Variant): Conversion {
  const compact = input.replace(/[ \t\r\n]/g, '')
  const label = variant === 'base64' ? 'Base64' : 'Base64URL'
  if (!compact) return { ok: false, error: 'Enter ' + label + ' data to decode.' }

  const index = compact.indexOf('=')
  if (index !== -1 && (index === 0 || compact.length % 4 !== 0 || !/^={1,2}$/.test(compact.slice(index)))) {
    return { ok: false, error: 'Invalid padding. Use trailing padding or omit it entirely.' }
  }
  const data = index === -1 ? compact : compact.slice(0, index)
  if (data.length % 4 === 1) return { ok: false, error: 'Invalid ' + label + ' length.' }
  if (!isCanonicalBase64(data, variant)) {
    return { ok: false, error: 'Invalid ' + label + ' alphabet or nonzero trailing bits.' }
  }
  try {
    return { ok: true, output: decodeBase64Text(data) }
  } catch {
    return { ok: false, error: 'Decoded data is not valid UTF-8 text.' }
  }
}

// Count UTF-8 bytes without allocating an encoded copy on each edit.
export function byteLength(text: string) {
  let bytes = 0
  for (let i = 0; i < text.length; i++) {
    const point = text.codePointAt(i)!
    if (point > 0xffff) {
      bytes += 4
      i++
    } else {
      bytes += point < 0x80 ? 1 : point < 0x800 ? 2 : 3
    }
  }
  return bytes
}

export function formatSize(bytes: number) {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 ** 2) return (bytes / 1024).toFixed(1) + ' KiB'
  return (bytes / 1024 ** 2).toFixed(1) + ' MiB'
}
