import { expect, it, vi } from 'vitest'
import { formatUuid, serialize } from './format'

const a = '550e8400-e29b-41d4-a716-446655440000'
const b = '017f22e2-79b0-7cc3-98c4-dc0c0c07398f'
const values = Object.freeze([a, b])

it.each([
  [false, true, false, a],
  [true, true, false, a.toUpperCase()],
  [false, false, false, '550e8400e29b41d4a716446655440000'],
  [false, true, true, '{' + a + '}'],
  [true, false, true, '{550E8400E29B41D4A716446655440000}'],
] as const)('formats uppercase=%s hyphens=%s braces=%s', (uppercase, hyphens, braces, expected) => {
  expect(formatUuid(a, { uppercase, hyphens, braces })).toBe(expected)
})

it('formats both versions without regeneration or mutation', () => {
  const secure = vi.fn()
  vi.stubGlobal('crypto', { randomUUID: secure, getRandomValues: secure })
  try {
    const formatted = values.map(value => formatUuid(value, { uppercase: true, braces: true, hyphens: false }))
    expect(formatted[1]).toBe('{017F22E279B07CC398C4DC0C0C07398F}')
    expect(JSON.parse(serialize(formatted, 'json'))).toEqual(formatted)
    expect(serialize(formatted, 'comma')).toBe(formatted.join(','))
    expect(values).toEqual([a, b])
    expect(secure).not.toHaveBeenCalled()
  } finally {
    vi.unstubAllGlobals()
  }
})

it.each([
  ['plain', '', a, a + '\n' + b],
  ['json', '[]', JSON.stringify([a], null, 2), JSON.stringify(values, null, 2)],
  ['comma', '', a, a + ',' + b],
  ['sql', '', "(\n  '" + a + "'\n)", "(\n  '" + a + "',\n  '" + b + "'\n)"],
] as const)('serializes empty, single and multiple values in order for %s', (format, empty, single, multiple) => {
  expect(serialize([], format)).toBe(empty)
  expect(serialize([a], format)).toBe(single)
  expect(serialize(values, format)).toBe(multiple)
})
