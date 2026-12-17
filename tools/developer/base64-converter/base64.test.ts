import { expect, it } from 'vitest'
import { byteLength, decode, encode, formatSize, initialWorkspace, swap, type Base64Workspace } from './base64'

it.each([
  ['f', 'Zg=='], ['fo', 'Zm8='], ['foo', 'Zm9v'], ['foob', 'Zm9vYg=='],
  ['fooba', 'Zm9vYmE='], ['foobar', 'Zm9vYmFy'], ['Hello World', 'SGVsbG8gV29ybGQ='],
  [' ', 'IA=='], ['\0', 'AA=='], ['\uFEFFhi', '77u/aGk='], ['😀', '8J+YgA=='],
])('matches standard padded and unpadded vectors for %j', (input, expected) => {
  for (const padding of [true, false]) {
    const output = padding ? expected : expected.replace(/=+$/, '')
    expect(encode(input, 'base64', padding)).toEqual({ ok: true, output })
    expect(decode(output, 'base64')).toEqual({ ok: true, output: input })
  }
})

it.each([
  ['࠾࠿', '4KC-4KC_'], ['😀', '8J-YgA=='], ['\uFEFFhi', '77u_aGk='],
])('uses the URL-safe alphabet for %j', (input, expected) => {
  for (const padding of [true, false]) {
    const output = padding ? expected : expected.replace(/=+$/, '')
    expect(encode(input, 'base64url', padding)).toEqual({ ok: true, output })
    expect(decode(output, 'base64url')).toEqual({ ok: true, output: input })
  }
})

it.each([
  'Selamat pagi', 'こんにちは', '中文', 'مرحبا', 'สวัสดี 🌍 hello', 'e\u0301', '\t \n  ',
  '  a  b  ', 'one\ntwo\r\nthree\r', '\\n\\u0061', '\uFEFF\0', '<script>throw 1</script>',
  'https://example.invalid/', 'a'.repeat(3071) + '😀',
])('round trips UTF-8 without normalization %#', text => {
  for (const variant of ['base64', 'base64url'] as const) {
    const result = encode(text, variant, false)
    expect(result.ok && decode(result.output, variant)).toEqual({ ok: true, output: text })
  }
})

it.each(['', '\ud800', 'text\udfff'])('rejects empty or malformed text %#', text => {
  expect(encode(text, 'base64', true)).toMatchObject({ ok: false })
})

it.each(['Zm9v\nYmFy', 'Zm9v\r\nYmFy', '  Z m\t9 vY\r\nmFy\t '])(
  'accepts only supported multiline separators %#',
  text => expect(decode(text, 'base64')).toEqual({ ok: true, output: 'foobar' }),
)

it.each([
  '', '\t \r\n', 'private-test!', 'Z g==!', 'a', 'AAAAA', 'Zg===', 'Z=g=', 'Zg=', 'Zm8==',
  'AAAA====', 'Zm9v=', '====', 'Zh==', 'Zh', 'Zm9=', 'Zm9', 'Zg\u00a0==', 'Zg\v==',
  'Zg\f==', 'Zg\u200b==', '4KC+4KC_', '4KC-4KC/',
])('rejects malformed input in either mode %#', input => {
  for (const variant of ['base64', 'base64url'] as const) {
    const result = decode(input, variant)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).not.toContain('private-test')
  }
})

it('rejects symbols from the other alphabet even for valid text', () => {
  expect(decode('4KC+4KC/', 'base64url').ok).toBe(false)
  expect(decode('4KC-4KC_', 'base64').ok).toBe(false)
})

it.each(['/w==', 'wK8=', '7aCA', '8J+Y'])('rejects invalid UTF-8 %#', input => {
  expect(decode(input, 'base64')).toEqual({ ok: false, error: 'Decoded data is not valid UTF-8 text.' })
})

it.each([['', 0], ['abc', 3], ['é', 2], ['日', 3], ['😀', 4], ['a😀日', 8]] as const)(
  'counts UTF-8 bytes of %j',
  (input, size) => expect(byteLength(input)).toBe(size),
)

it.each([
  [0, '0 B'], [1023, '1023 B'], [1024, '1.0 KiB'], [1536, '1.5 KiB'],
  [1048576, '1.0 MiB'], [2400000, '2.3 MiB'],
] as const)('displays %d bytes', (bytes, label) => expect(formatSize(bytes)).toBe(label))

it('swaps without converting or mutating text and keeps preferences', () => {
  expect(swap(initialWorkspace)).toBe(initialWorkspace)
  const state: Base64Workspace = {
    input: ' Zg==\n', result: { kind: 'decoded', output: 'f' }, variant: 'base64url', padding: true,
  }
  const swapped = swap(state)
  expect(swapped).toEqual({ ...state, input: 'f', result: { output: ' Zg==\n', kind: 'swapped' } })
  expect(swap(swapped)).toMatchObject({ input: state.input, result: { output: 'f' } })
})

it.each([100_000, 1_000_000])('converts roughly %i bytes and rejects large invalid data', size => {
  const input = 'a日😀'.repeat(size / 8)
  expect(byteLength(input)).toBe(size)
  const result = encode(input, 'base64', true)
  if (!result.ok) throw new Error(result.error)
  expect(decode(result.output, 'base64')).toEqual({ ok: true, output: input })
  expect(decode(result.output + '!', 'base64').ok).toBe(false)
})
