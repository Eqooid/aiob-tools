import { expect, it, vi } from 'vitest'
import { decodeJwt } from './jwt'

function encode(text: string) {
  return btoa(Array.from(new TextEncoder().encode(text), byte => String.fromCharCode(byte)).join(''))
    .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

const header = encode('{"alg":"HS256","typ":"JWT","custom":true}')
const token = header + '.e30.-_8'

it.each(['e30=', 'e3\n0', 'e3\t0', 'e31', 'e+0', 'e/0', '_w'])(
  'keeps compact payload validation strict after shared decoding extraction %#',
  body => {
    const result = decodeJwt(header + '.' + body + '.AA')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).not.toContain(header)
  },
)

function inspect(text: string) {
  const result = decodeJwt(text, 0)
  if (!result.ok) throw new Error(result.error)
  return result.decoded
}

it.each(['', 'Bearer ', 'bearer ', 'BeArEr \t  ', '\n ', '  Bearer  '])(
  'accepts an empty claims object with prefix %j and trailing whitespace',
  prefix => {
    const result = inspect(prefix + token + ' \n')
    expect(result.header).toContain('  "custom": true')
    expect(result.payload).toBe('{}')
    expect(result.signature).toBe('-_8')
    expect(result.unsecured).toBe(false)
    expect(result.evaluatedAt).toBe('1970-01-01T00:00:00.000Z')
  },
)

it.each([
  ['', 'Enter'], ['  \t', 'Enter'], ['Bearer ', 'Enter'],
  ['Bearer Bearer ' + token, 'whitespace'], [token + ' ' + token, 'whitespace'],
  [token + token, 'Encrypted'], [header + '.e 30.AA', 'whitespace'],
  ['.e30.AA', 'Missing protected'], [header + '..AA', 'Detached'],
  ['a.b', 'three'], ['a.b.c.d', 'three'], ['a.b.c.d.e', 'Encrypted'], ['a.b.c.d.e.f', 'three'],
  ['*.e30.AA', 'Base64URL'], [header + '.a.AA', 'Base64URL'],
  [header + '.e30=.AA', 'Base64URL'], [header + '.e31.AA', 'Base64URL'],
  [header + '.e30.abc+', 'signature'], [header + '.e30.A', 'signature'],
  [header + '.e30.AB', 'signature'], [header + '.e30.', 'requires a signature'],
  ['_w.e30.AA', 'UTF-8'], [header + '.wK8.AA', 'UTF-8'],
  [encode('{') + '.e30.AA', 'Invalid JSON'], [header + '.' + encode('[') + '.AA', 'Invalid JSON'],
  ['e30.e30.AA', 'algorithm'],
  [encode('{"alg":"none"}') + '.e30.AA', 'empty signature'],
  [encode('{"alg":"HS256","cty":"JWT"}') + '.e30.AA', 'Nested'],
  [encode('{"alg":"HS256","b64":false}') + '.e30.AA', 'Unencoded'],
  [encode('{"alg":"HS256","crit":["ext"]}') + '.e30.AA', 'Critical'],
  [encode('{"alg":"HS256","enc":"example"}') + '.e30.AA', 'Encrypted'],
  [encode('{"alg":"HS256","alg":"none"}') + '.e30.', 'Duplicate'],
  [header + '.' + encode('{"exp":1,"\\u0065xp":2}') + '.AA', 'Duplicate'],
])('rejects unsupported or malformed input %#', (input, reason) => {
  expect(decodeJwt(input)).toEqual({ ok: false, error: expect.stringContaining(reason) })
})

it.each(['[]', 'null', '1', 'false', '"text"'])('rejects %s in either object position', text => {
  for (const input of [encode(text) + '.e30.AA', header + '.' + encode(text) + '.AA']) {
    expect(decodeJwt(input)).toMatchObject({ ok: false, error: expect.stringContaining('JSON object') })
  }
})

it('marks an explicitly unsecured token with no signature', () => {
  expect(inspect(encode('{"alg":"none"}') + '.e30.')).toMatchObject({ unsecured: true, signature: '' })
})

it('retains Unicode, nested claims, escapes and original numbers in displayed JSON', () => {
  const payload = '{"id":9007199254740993,"amount":0.123456789012345678901,"nested":["Selamat pagi","ภาษาไทย 🌍","\\u0061",{"a":1,"a":2}]}'
  const result = inspect(header + '.' + encode(payload) + '.AA')
  for (const text of ['9007199254740993', '0.123456789012345678901', 'Selamat pagi', 'ภาษาไทย 🌍', '\\u0061', '"a": 1', '"a": 2']) {
    expect(result.payload).toContain(text)
  }
})

it('keeps untrusted data inert without network or cryptographic calls', () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Unexpected fetch'))
  const verify = vi.spyOn(crypto.subtle, 'verify')
  try {
    const text = '{"__proto__":{"polluted":1},"constructor":{"prototype":{"polluted":1}},"iss":"https://example.invalid","html":"<script>throw 1</script>"}'
    const decoded = inspect(header + '.' + encode(text) + '.AA')
    expect(decoded.payload).toContain('<script>throw 1</script>')
    expect(decoded.payload).toContain('"__proto__"')
    expect(Object.prototype).not.toHaveProperty('polluted')
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(verify).not.toHaveBeenCalled()
  } finally {
    vi.restoreAllMocks()
  }
})

it('redacts parser excerpts and compact data', () => {
  const body = encode('{"secret":"private-test-value",}')
  const result = decodeJwt(header + '.' + body + '.AA')
  expect(result).toEqual({ ok: false, error: 'Payload — Invalid JSON.' })
})

it('rejects unusually large input before processing', () => {
  expect(decodeJwt('a'.repeat(4 * 1024 * 1024 + 1))).toMatchObject({ ok: false })
})
