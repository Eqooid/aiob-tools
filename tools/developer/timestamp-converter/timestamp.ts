import { resolveLocal } from './timezone'

const SECOND = 1_000_000_000n
const MILLISECOND = 1_000_000n
const MICROSECOND = 1_000n
const TICK = 100n
const EPOCH_TICKS = 621_355_968_000_000_000n
const MAX_TICKS = 3_155_378_975_999_999_999n
const MIN = -EPOCH_TICKS * TICK
const END = (MAX_TICKS + 1n - EPOCH_TICKS) * TICK
const rangeError = 'The UTC date must be in years 0001 through 9999.'

export const formats = ['Auto detect', 'Unix seconds', 'Unix milliseconds', 'Unix microseconds',
  'Unix nanoseconds', '.NET UTC Ticks', 'ISO 8601'] as const
type Format = typeof formats[number]
type Explicit = Exclude<Format, 'Auto detect'>
export const bases = ['UTC', 'Browser local time', 'Explicit UTC offset'] as const
type Calendar = { date: string; time: string; milliseconds: string; basis: typeof bases[number]; offset: string }
export type TimestampWorkspace = {
  mode: 'Timestamp / ISO' | 'Date & Time'
  input: string
  format: Format
  calendar: Calendar
  zones: string[]
}

export const initial: TimestampWorkspace = {
  mode: 'Timestamp / ISO', input: '', format: 'Auto detect', zones: [],
  calendar: { date: '', time: '00:00:00', milliseconds: '000', basis: 'UTC', offset: '+00:00' },
}

type Result = { ns: bigint; format: Explicit } | { error: string }

function checked(ns: bigint, format: Explicit): Result {
  return ns < MIN || ns >= END ? { error: rangeError } : { ns, format }
}

function fractionNs(digits: string) {
  return BigInt(digits.padEnd(9, '0'))
}

function calendar(date: string, time: string, fraction: string, zone: string, local?: string): Result {
  if (!/^\d{4}-\d\d-\d\d$/.test(date)) return { error: 'Enter a date in YYYY-MM-DD format.' }
  const [year, month, day] = date.split('-').map(Number) as [number, number, number]
  const wall = new Date(0)
  wall.setUTCFullYear(year, month - 1, day)
  if (!year || wall.toISOString().slice(0, 10) !== date) return { error: 'Enter a valid calendar date.' }
  if (!/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(time)) return { error: 'Enter a valid time in HH:mm:ss format.' }
  wall.setUTCHours(Number(time.slice(0, 2)), Number(time.slice(3, 5)), Number(time.slice(6)))
  let ms = wall.getTime()
  if (zone === 'local') {
    const resolved = resolveLocal(ms, local)
    if ('error' in resolved) return resolved
    ms = resolved.ms
  } else if (zone !== 'Z') {
    if (!/^[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00)$/.test(zone)) {
      return { error: 'Enter an offset from -14:00 through +14:00.' }
    }
    const minutes = Number(zone.slice(1, 3)) * 60 + Number(zone.slice(4))
    ms -= (zone[0] === '-' ? -1 : 1) * minutes * 60_000
  }
  return checked(BigInt(ms) * MILLISECOND + fractionNs(fraction), 'ISO 8601')
}

export function parseCalendar(fields: Calendar, local?: string): Result {
  const { date, time, milliseconds, basis, offset } = fields
  if (!date && time === '00:00:00' && milliseconds === '000') return { error: '' }
  if (!/^\d{1,3}$/.test(milliseconds)) return { error: 'Enter milliseconds from 0 through 999.' }
  if (basis === 'Explicit UTC offset' && !/^[+-]/.test(offset)) return { error: 'Enter a signed offset such as +05:30.' }
  return calendar(date, time, milliseconds.padStart(3, '0'),
    basis === 'UTC' ? 'Z' : basis === 'Browser local time' ? 'local' : offset, local)
}

function parseIso(text: string): Result {
  const match = text.match(/^(\d{4}-\d\d-\d\d)T(\d\d:\d\d:\d\d)(?:\.(\d+))?(Z|[+-]\d\d:\d\d)$/)
  if (!match) return { error: 'Enter an ISO date and time with seconds and Z or a UTC offset.' }
  if (match[3] && match[3].length > 9) return { error: 'Use up to nine fractional digits.' }
  return calendar(match[1]!, match[2]!, match[3] ?? '', match[4]!)
}

function detect(integer: string): Exclude<Explicit, 'ISO 8601'> {
  const digits = integer.replace(/^[+-]?0*/, '')
  if (digits.length <= 10) return 'Unix seconds'
  if (digits.length <= 13) return 'Unix milliseconds'
  if (digits.length <= 16) return 'Unix microseconds'
  // Only treat positive ticks spanning 1970–2099 as a contemporary ticks candidate.
  if (digits.length === 18 && !integer.startsWith('-')) {
    const ticks = BigInt(digits)
    const start2100 = EPOCH_TICKS + 4_102_444_800n * (SECOND / TICK)
    if (ticks >= EPOCH_TICKS && ticks < start2100) return '.NET UTC Ticks'
  }
  return 'Unix nanoseconds'
}

export function parseTimestamp(input: string, format: Format = 'Auto detect'): Result {
  // The longest ISO form takes 35 characters. Bound pasted padding and leading zeros before BigInt.
  if (input.length > 128) return { error: 'Timestamp input exceeds 128 characters.' }
  const text = input.trim()
  if (!text) return { error: '' }
  if (format === 'ISO 8601' || (format === 'Auto detect' && /^\d{4}-/.test(text))) return parseIso(text)
  const match = text.match(/^([+-]?\d+)(?:\.(\d+))?$/)
  if (!match) return { error: 'Enter a valid timestamp.' }
  const integer = match[1]!
  const fraction = match[2]
  const unit = format === 'Auto detect' ? (fraction ? 'Unix seconds' : detect(integer)) : format
  if (fraction && unit !== 'Unix seconds') return { error: 'Use a whole number or select Unix seconds.' }
  if (fraction && fraction.length > 9) return { error: 'Use up to nine fractional digits.' }
  const value = BigInt(integer)
  if (unit === '.NET UTC Ticks') {
    if (value < 0n || value > MAX_TICKS) return { error: 'Enter ticks from 0 through ' + MAX_TICKS + '.' }
    return checked((value - EPOCH_TICKS) * TICK, unit)
  }
  if (unit === 'Unix seconds') {
    const sign = integer.startsWith('-') ? -1n : 1n
    return checked(value * SECOND + sign * fractionNs(fraction ?? ''), unit)
  }
  const scale = { 'Unix milliseconds': MILLISECOND, 'Unix microseconds': MICROSECOND, 'Unix nanoseconds': 1n }
  return checked(value * scale[unit], unit)
}

function floor(ns: bigint, unit: bigint) {
  return ns / unit - (ns % unit < 0n ? 1n : 0n)
}

function digits(ns: bigint) {
  return ns.toString().padStart(9, '0').replace(/0+$/, '')
}

export function results(ns: bigint) {
  if (ns < MIN || ns >= END) throw new RangeError(rangeError)
  const ms = Number(floor(ns, MILLISECOND))
  const fraction = digits(ns - floor(ns, SECOND) * SECOND)
  const iso = new Date(ms).toISOString().slice(0, 20) + fraction.padEnd(3, '0') + 'Z'
  const magnitude = ns < 0n ? -ns : ns
  const decimal = digits(magnitude % SECOND)
  const seconds = (ns < 0n ? '-' : '') + String(magnitude / SECOND) + (decimal ? '.' + decimal : '')
  const values: Record<Explicit, string> = {
    'Unix seconds': seconds,
    'Unix milliseconds': String(ms),
    'Unix microseconds': String(floor(ns, MICROSECOND)),
    'Unix nanoseconds': String(ns),
    '.NET UTC Ticks': String(floor(ns, TICK) + EPOCH_TICKS),
    'ISO 8601': iso,
  }
  const reduced = [ns % MILLISECOND && 'milliseconds', ns % MICROSECOND && 'microseconds', ns % TICK && '.NET ticks'].filter(Boolean)
  return { values, ms, fraction, reduced }
}

export function snapshot(state: TimestampWorkspace, now: number): TimestampWorkspace {
  const { values } = results(BigInt(now) * MILLISECOND)
  const iso = values['ISO 8601']
  if (state.mode === 'Timestamp / ISO') {
    return { ...state, input: state.format === 'Auto detect' ? iso : values[state.format] }
  }
  return { ...state, calendar: { ...initial.calendar, date: iso.slice(0, 10), time: iso.slice(11, 19), milliseconds: iso.slice(20, 23) } }
}

const relativeFormat = new Intl.RelativeTimeFormat('en')
export function relative(ns: bigint, now: number) {
  const seconds = Number((ns - BigInt(now) * MILLISECOND) / SECOND)
  const distance = Math.abs(seconds)
  if (!distance) return 'Just now'
  const [unit, size] = distance >= 86400 ? ['day', 86400] as const : distance >= 3600 ? ['hour', 3600] as const
    : distance >= 60 ? ['minute', 60] as const : ['second', 1] as const
  return relativeFormat.format(Math.trunc(seconds / size), unit)
}
