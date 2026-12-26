import { expect, it, vi } from 'vitest'
import { formats, initial, parseCalendar, parseTimestamp, relative, results, snapshot } from './timestamp'

const epoch = '1970-01-01T00:00:00.000Z'
const jan = 1735689600000000000n
const date = '2025-01-01'
function convert(...args: Parameters<typeof parseTimestamp>) {
  const parsed = parseTimestamp(...args)
  if ('error' in parsed) throw Error(parsed.error)
  return results(parsed.ns).values
}

it.each([
  ['0', epoch], ['1', '1970-01-01T00:00:01.000Z'], ['-1', '1969-12-31T23:59:59.000Z'],
  ['86400', '1970-01-02T00:00:00.000Z'], ['1735689600', '2025-01-01T00:00:00.000Z'],
  ['-0.001', '1969-12-31T23:59:59.999Z'], ['-0.000000001', '1969-12-31T23:59:59.999999999Z'],
  ['-1.500000001', '1969-12-31T23:59:58.499999999Z'],
])('formats %s seconds as UTC', (input, iso) => expect(convert(input)['ISO 8601']).toBe(iso))

it.each([
  ['1735689600', 'Unix seconds'], ['1735689600000', 'Unix milliseconds'],
  ['1735689600000000', 'Unix microseconds'], ['1735689600000000000', 'Unix nanoseconds'],
  ['638712864000000000', '.NET UTC Ticks'], ['1735689600.000', 'Unix seconds'],
  [date + 'T00:00:00Z', 'ISO 8601'],
])('detects %s with the correct interpretation', (text, format) => {
  expect(parseTimestamp(text)).toEqual({ ns: jan, format })
})

it.each([
  ['0', 'Unix seconds'], ['1000', 'Unix seconds'], ['-0001000', 'Unix seconds'],
  ['12345678901', 'Unix milliseconds'], ['-1735689600000', 'Unix milliseconds'],
  ['12345678901234', 'Unix microseconds'], ['12345678901234567', 'Unix nanoseconds'],
  ['123456789012345678', 'Unix nanoseconds'], ['-638712864000000000', 'Unix nanoseconds'],
  ['621355967999999999', 'Unix nanoseconds'], ['621355968000000000', '.NET UTC Ticks'],
  ['662380415999999999', '.NET UTC Ticks'], ['662380416000000000', 'Unix nanoseconds'],
])('uses fixed auto detection for %s', (text, format) => expect(parseTimestamp(text)).toMatchObject({ format }))

it('keeps explicit overrides independent of digit count', () => {
  expect(convert('1000', 'Unix milliseconds')['Unix seconds']).toBe('1')
  expect(convert('1000', 'Unix nanoseconds')['Unix seconds']).toBe('0.000001')
  expect(convert('9007199254740993', 'Unix microseconds')['Unix nanoseconds']).toBe('9007199254740993000')
  expect(convert('9007199254740993', 'Unix nanoseconds')['Unix nanoseconds']).toBe('9007199254740993')
})

it.each([
  ['0', '0001-01-01T00:00:00.000Z'], ['621355968000000000', epoch],
  ['621355967999999999', '1969-12-31T23:59:59.9999999Z'],
  ['621355968000000001', '1970-01-01T00:00:00.0000001Z'],
  ['638712864000000001', '2025-01-01T00:00:00.0000001Z'],
  ['3155378975999999999', '9999-12-31T23:59:59.9999999Z'],
])('round trips %s UTC ticks exactly', (ticks, iso) => {
  expect(convert(ticks, '.NET UTC Ticks')['ISO 8601']).toBe(iso)
  expect(convert(iso)['.NET UTC Ticks']).toBe(ticks)
})

it.each(['-1', '3155378976000000000', '1.0001', '0x10'])('rejects invalid ticks %s', value => {
  expect(parseTimestamp(value, '.NET UTC Ticks')).toHaveProperty('error')
})

it('reports reduced precision separately from copyable results', () => {
  const result = results(jan + 123456789n)
  expect(result.reduced).toEqual(['milliseconds', 'microseconds', '.NET ticks'])
  expect(result.values).toEqual({
    'Unix seconds': '1735689600.123456789', 'Unix milliseconds': '1735689600123',
    'Unix microseconds': '1735689600123456', 'Unix nanoseconds': '1735689600123456789',
    '.NET UTC Ticks': '638712864001234567', 'ISO 8601': '2025-01-01T00:00:00.123456789Z',
  })
  expect(results(jan).reduced).toEqual([])
  expect(results(100n).reduced).toEqual(['milliseconds', 'microseconds'])
  expect(results(-1000n).reduced).toEqual(['milliseconds'])
})

it.each([
  ['0.1', 100000000n], ['0.001', 1000000n], ['0.000001', 1000n], ['0.000000001', 1n],
  ['-0.000000001', -1n], ['-0.000001', -1000n], ['-0.001', -1000000n], ['-1.5', -1500000000n],
  ['-1.000000001', -1000000001n], ['1735689600.123456789', jan + 123456789n],
] as const)('preserves fractional seconds %s', (text, ns) => {
  expect(parseTimestamp(text)).toMatchObject({ ns })
  expect(results(ns).values['Unix seconds']).toBe(text)
  expect(parseTimestamp(results(ns).values['ISO 8601'])).toMatchObject({ ns })
})

it.each([
  [-1n, '-1', '-1'], [-1000n, '-1', '-1'], [-1001n, '-1', '-2'], [-999999n, '-1', '-1000'],
  [-1000000n, '-1', '-1000'], [-1000001n, '-2', '-1001'], [999999n, '0', '999'],
] as const)('floors integer units for %s ns', (ns, ms, us) => {
  expect(results(ns).values).toMatchObject({ 'Unix milliseconds': ms, 'Unix microseconds': us })
})

it('floors ticks before epoch and removes negative zero', () => {
  expect(results(-1n).values['.NET UTC Ticks']).toBe('621355967999999999')
  expect(convert('-0.000')['Unix seconds']).toBe('0')
})

it.each(['07:00:00+07:00', '08:00:00+08:00', '05:30:00+05:30', '05:45:00+05:45', '14:00:00+14:00',
  '00:00:00Z', '00:00:00-00:00'])('applies %s before producing UTC', text => {
  expect(parseTimestamp(date + 'T' + text)).toMatchObject({ ns: jan })
})

it.each(['.1', '.123', '.123456', '.123456789'])('retains ISO precision %s across a year boundary', fraction => {
  expect(parseTimestamp('2024-12-31T19:00:00' + fraction + '-05:00')).toMatchObject({
    ns: jan + BigInt(fraction.slice(1).padEnd(9, '0')),
  })
})

it.each(['0001-01-01', '0099-12-31', '0100-01-01', '2000-02-29', '2024-02-29', '9999-12-31'])(
  'retains the four-digit calendar date %s', date => {
    expect(convert(date + 'T00:00:00Z')['ISO 8601']).toBe(date + 'T00:00:00.000Z')
  })

it('checks both UTC boundaries down to the nanosecond', () => {
  const end = '9999-12-31T23:59:59.999999999Z'
  expect(convert(end)['ISO 8601']).toBe(end)
  expect(convert(end)['.NET UTC Ticks']).toBe('3155378975999999999')
  expect(convert('-62135596800', 'Unix seconds')['ISO 8601']).toBe('0001-01-01T00:00:00.000Z')
  for (const ns of ['-62135596800000000001', '253402300800000000000']) {
    expect(parseTimestamp(ns, 'Unix nanoseconds')).toHaveProperty('error')
  }
})

it.each(['0000-01-01', '10000-01-01', '2025-02-29', '2025-02-30', '1900-02-29', '2025-04-31',
  '2025-00-01', '2025-13-01', '2025-01-00', '2025-01-32', '1'.repeat(10000)])('rejects invalid calendar date %#', date => {
  expect(parseCalendar({ ...initial.calendar, date })).toHaveProperty('error')
  expect(parseTimestamp(date + 'T00:00:00Z')).toHaveProperty('error')
})

it.each(['24:00:00Z', '00:60:00Z', '23:59:60Z', '00:00:00', '00:00:00.1234567890Z', '00:00:00Zx',
  '00:00:00+14:01', '00:00:00-14:01', '00:00:00+15:00', '00:00:00+01:60', '00:00:00+0100',
])('rejects unsupported ISO time %s', time => expect(parseTimestamp(date + 'T' + time)).toHaveProperty('error'))

it.each(['0001-01-01T00:00:00+00:01', '9999-12-31T23:59:59-14:00'])('rejects UTC overflow for %s', iso => {
  expect(parseTimestamp(iso)).toHaveProperty('error')
})

it.each(['1000', '-1', '0.5', '', 'abc'])('rejects invalid milliseconds %#', milliseconds => {
  expect(parseCalendar({ ...initial.calendar, date, milliseconds })).toHaveProperty('error')
})

it('uses calendar UTC or an explicit offset independently of the browser', () => {
  expect(parseCalendar({ ...initial.calendar, date, milliseconds: '1' })).toMatchObject({ ns: jan + 1000000n })
  expect(parseCalendar({ ...initial.calendar, date, time: '05:45:00', basis: 'Explicit UTC offset', offset: '+05:45' },
    'America/New_York')).toMatchObject({ ns: jan })
  expect(parseCalendar({ ...initial.calendar, date, basis: 'Explicit UTC offset', offset: 'Z' })).toHaveProperty('error')
})

it.each(['', ' ', '1e3', '1.2.3', '1.', '1.0000000000', '1x', 'NaN', 'Infinity', '--2', '1'.repeat(100000),
  '<script>alert(1)</script>', '\ud800', 'javascript:void(0)', '0x10'])('rejects invalid input safely %#', text => {
  expect(parseTimestamp(text)).toHaveProperty('error')
})

it.each(['Unix milliseconds', 'Unix microseconds', 'Unix nanoseconds'] as const)('rejects fractional %s', format => {
  expect(parseTimestamp('1.25', format)).toHaveProperty('error')
})

it.each(formats)('captures a single millisecond instant in %s', format => {
  const state = snapshot({ ...initial, format }, 1735689600123)
  expect(parseTimestamp(state.input, state.format)).toMatchObject({ ns: jan + 123000000n })
})

it('captures UTC calendar fields while retaining the independent precision draft', () => {
  const state = snapshot({ ...initial, input: '0.000000001', mode: 'Date & Time' }, 1735689600123)
  expect(state.input).toBe('0.000000001')
  expect(parseCalendar(state.calendar)).toMatchObject({ ns: jan + 123000000n })
})

it.each([
  [0, 'Just now'], [999, 'Just now'], [-999, 'Just now'], [-1000, '1 second ago'], [59000, 'in 59 seconds'],
  [-60000, '1 minute ago'], [120000, 'in 2 minutes'], [3599999, 'in 59 minutes'], [-3600000, '1 hour ago'],
  [86399999, 'in 23 hours'], [86400000, 'in 1 day'], [-172800000, '2 days ago'],
] as const)('uses relative thresholds for %s ms', (delta, label) => {
  expect(relative(jan + BigInt(delta) * 1000000n, 1735689600000)).toBe(label)
})

it('keeps conversion local and never echoes invalid data', () => {
  const fetch = vi.spyOn(globalThis, 'fetch')
  try {
    expect(JSON.stringify(parseTimestamp('SECRET'))).not.toContain('SECRET')
    expect(convert('0')['ISO 8601']).toBe(epoch)
    expect(fetch).not.toHaveBeenCalled()
  } finally { fetch.mockRestore() }
})
