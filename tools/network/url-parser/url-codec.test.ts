import { expect, it, vi } from 'vitest'
import { convert, swap } from './url-codec'

for (const mode of ['Component', 'Full URI'] as const) {
  it.each(['', 'hello', '世界', '🚀', '\n a b\t', 'a+b&x=y#?', '100%', 'https://example.com/test?q=a b',
    'https://localhost:5001/auth/callback?returnUrl=/dashboard', 'https://example.com/?next=%2Forders',
  ])('matches native ' + mode + ' behavior for %s', input => {
    const output = mode === 'Component' ? encodeURIComponent(input) : encodeURI(input)
    expect(convert(input, mode, 'Encode')).toEqual({ ok: true, output })
    expect(convert(output, mode, 'Decode')).toEqual({ ok: true, output: input })
  })

  it.each(['%', '%ZZ', 'hello%2', '%E0%A4%A', '%FF', '%C0%AF'])('rejects malformed ' + mode + ' data %#', text => {
    expect(convert('SECRET' + text, mode, 'Decode')).toEqual({ ok: false, error: 'Invalid percent-encoded input.' })
  })

  it.each(['\ud800', 'a\udfff'])('handles malformed Unicode in ' + mode + ' %#', text => {
    for (const operation of ['Encode', 'Decode'] as const) {
      expect(convert(text, mode, operation)).toEqual({ ok: false, error: 'The input contains invalid Unicode characters.' })
    }
  })
}

it('distinguishes reserved separators and preserves plus signs', () => {
  const input = 'a+b%2F%23%3F%26%3D'
  expect(convert(input, 'Component', 'Decode')).toEqual({ ok: true, output: 'a+b/#?&=' })
  expect(convert(input, 'Full URI', 'Decode')).toEqual({ ok: true, output: input })
})

it('swaps without transforming again and requires a separate second decode', () => {
  const result = convert('%252F', 'Component', 'Decode')
  const next = swap({ input: '%252F', mode: 'Component', result })
  expect(next.input).toBe('%2F')
  expect(next.result).toEqual({ ok: true, output: '%252F' })
  expect(convert(next.input, next.mode, 'Decode')).toEqual({ ok: true, output: '/' })
  expect(swap({ input: '%', mode: 'Full URI', result: convert('%', 'Full URI', 'Decode') }).input).toBe('%')
})

it('processes long text locally', () => {
  const request = vi.spyOn(globalThis, 'fetch')
  try {
    const input = 'a+b 🌍'.repeat(10000)
    expect(convert(input, 'Component', 'Encode')).toEqual({ ok: true, output: encodeURIComponent(input) })
    expect(request).not.toHaveBeenCalled()
  } finally {
    request.mockRestore()
  }
})
