import { expect, it, vi } from 'vitest'
import { canonical, defaults, discover, zonedTime, zoneFormatter } from './timezone'
import { initial, parseCalendar } from './timestamp'

const january = 1735689600000
it.each([
  ['UTC', 'UTC+00:00', '2025-01-01 00:00:00'],
  ['Asia/Jakarta', 'UTC+07:00', '2025-01-01 07:00:00'],
  ['Asia/Singapore', 'UTC+08:00', '2025-01-01 08:00:00'],
  ['Asia/Tokyo', 'UTC+09:00', '2025-01-01 09:00:00'],
  ['Asia/Kolkata', 'UTC+05:30', '2025-01-01 05:30:00'],
  ['Asia/Kathmandu', 'UTC+05:45', '2025-01-01 05:45:00'],
  ['Australia/Sydney', 'UTC+11:00', '2025-01-01 11:00:00'],
  ['Europe/London', 'UTC+00:00', '2025-01-01 00:00:00'],
  ['America/New_York', 'UTC-05:00', '2024-12-31 19:00:00'],
  ['America/Los_Angeles', 'UTC-08:00', '2024-12-31 16:00:00'],
])('formats midnight UTC in %s with the full fraction', (zone, offset, text) => {
  expect(zonedTime(zoneFormatter(zone), january + 123, '123456789')).toEqual({ offset, text: text + '.123456789' })
})

it.each([
  ['Europe/London', 'UTC+00:00', 'UTC+01:00'], ['America/New_York', 'UTC-05:00', 'UTC-04:00'],
  ['Australia/Sydney', 'UTC+11:00', 'UTC+10:00'],
])('uses the selected date for seasonal offsets in %s', (zone, winter, summer) => {
  const format = zoneFormatter(zone)!
  expect(format(Date.UTC(2025, 0, 15))?.label).toBe(winter)
  expect(format(Date.UTC(2025, 6, 15))?.label).toBe(summer)
})

it('retains historical offset seconds when supplied by Intl', () => {
  const ms = Date.UTC(1890, 0, 1)
  const result = zonedTime(zoneFormatter('Europe/Paris'), ms, '')
  const raw = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Paris', timeZoneName: 'longOffset' }).format(ms)
  if (raw.includes('00:09:21')) expect(result).toEqual({ offset: 'UTC+00:09:21', text: '1890-01-01 00:09:21' })
  expect(result).toBeDefined()
})

it('does not display out-of-range years after timezone conversion', () => {
  expect(zonedTime(zoneFormatter('America/New_York'), -62135596800000, '')).toBeUndefined()
  expect(zonedTime(zoneFormatter('Asia/Tokyo'), 253402300799999, '999')).toBeUndefined()
})

it.each(['', 'Not/AZone', '<input>', 'Z'.repeat(500), '+08:00'])('rejects invalid identifiers %#', name => {
  expect(canonical(name)).toBeUndefined()
})

it.each(['UTC', 'Asia/Jakarta', 'Asia/Singapore', 'Unknown/Zone'])('prevents repeated defaults for %s', name => {
  expect(defaults(name)).toEqual(name === 'Asia/Singapore'
    ? ['UTC', 'Asia/Singapore', 'Asia/Jakarta'] : ['UTC', 'Asia/Jakarta', 'Asia/Singapore'])
})

it('keeps distinct zones with identical offsets and discovers common zones', () => {
  expect(defaults('Asia/Shanghai')).toContain('Asia/Singapore')
  expect(defaults('Asia/Shanghai')).toContain('Asia/Shanghai')
  expect(discover()).toContain('Asia/Kathmandu')
  expect(zoneFormatter('Invalid/Zone')).toBeUndefined()
})

it('falls back to common validated identifiers without enumeration', () => {
  const spy = vi.spyOn(Intl, 'supportedValuesOf').mockImplementation(() => { throw Error() })
  try {
    const list = discover()
    expect(list).toContain('America/Chicago')
    expect(list.every(canonical)).toBe(true)
  } finally { spy.mockRestore() }
})

it.each([
  ['America/New_York', '2025-03-09', '02:30:00', 'does not exist'],
  ['America/New_York', '2025-11-02', '01:30:00', 'ambiguous'],
  ['Australia/Lord_Howe', '2025-04-06', '01:45:00', 'ambiguous'],
  ['Australia/Lord_Howe', '2025-10-05', '02:15:00', 'does not exist'],
  ['Pacific/Apia', '2011-12-30', '12:00:00', 'does not exist'],
  ['Invalid/Zone', '2025-01-01', '12:00:00', 'unavailable'],
])('validates the local wall time for %s on %s', (zone, date, time, message) => {
  expect(parseCalendar({ ...initial.calendar, basis: 'Browser local time', date, time }, zone))
    .toEqual({ error: expect.stringContaining(message) })
})

it('resolves local timestamps on both sides of a daylight saving gap', () => {
  const fields = { ...initial.calendar, basis: 'Browser local time' as const, date: '2025-03-09' }
  for (const [time, hour] of [['01:30:00', 6], ['03:30:00', 7]] as const) {
    expect(parseCalendar({ ...fields, time }, 'America/New_York')).toMatchObject({
      ns: BigInt(Date.UTC(2025, 2, 9, hour, 30)) * 1000000n,
    })
  }
})
