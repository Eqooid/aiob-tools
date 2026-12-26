const common = ['UTC', 'Asia/Jakarta', 'Asia/Singapore', 'Asia/Tokyo', 'Asia/Shanghai', 'Asia/Kolkata',
  'Asia/Kathmandu', 'Australia/Sydney', 'Europe/London', 'Europe/Berlin', 'America/New_York',
  'America/Chicago', 'America/Los_Angeles']

export function canonical(zone: string) {
  if (!zone || zone.length > 100 || /^[+-]/.test(zone)) return
  try {
    return new Intl.DateTimeFormat('en', { timeZone: zone }).resolvedOptions().timeZone
  } catch {
    return undefined
  }
}

export function localZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined
  } catch {
    return undefined
  }
}

export function defaults(local = localZone()) {
  return [...new Set(['UTC', canonical(local ?? ''), 'Asia/Jakarta', 'Asia/Singapore'].filter((z): z is string => !!z))]
}

export function discover() {
  let zones: string[] = []
  try {
    zones = Intl.supportedValuesOf('timeZone')
  } catch { /* Older runtimes can still format individual identifiers. */ }
  return [...new Set([...zones, ...common.filter(canonical)])].sort()
}

// A separate formatter per displayed zone can be reused when the selected instant changes.
export function zoneFormatter(zone: string) {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' })
    return (ms: number) => {
      const name = formatter.formatToParts(ms).find(p => p.type === 'timeZoneName')?.value
      if (name === 'GMT') return { label: 'UTC+00:00', offset: 0 }
      const match = name?.match(/^GMT([+-])(\d\d):(\d\d)(?::(\d\d))?$/)
      if (!match) return
      const seconds = Number(match[2]) * 3600 + Number(match[3]) * 60 + Number(match[4] ?? 0)
      return { label: name!.replace('GMT', 'UTC'), offset: seconds * 1000 * (match[1] === '-' ? -1 : 1) }
    }
  } catch {
    return undefined
  }
}

export function zonedTime(format: ReturnType<typeof zoneFormatter>, ms: number, fraction: string) {
  const zone = format?.(ms)
  if (!zone) return
  const wall = new Date(ms + zone.offset)
  if (wall.getUTCFullYear() < 1 || wall.getUTCFullYear() > 9999) return
  const date = wall.toISOString().slice(0, 19).replace('T', ' ')
  return { offset: zone.label, text: date + (fraction ? '.' + fraction : '') }
}

// Try nearby offsets, then require the candidate instant to map back to the requested wall time.
// This also covers transitions that move clocks by a fraction of an hour or skip a whole day.
export function resolveLocal(wall: number, local = localZone()) {
  const format = local && zoneFormatter(local)
  const unavailable = { error: 'Local timezone unavailable. Use an explicit UTC offset.' }
  if (!format) return unavailable
  const candidates = new Set<number>()
  const hour = 3_600_000
  for (let delta = -36; delta <= 36; delta += 12) {
    const sample = format(wall + delta * hour)
    if (!sample) return unavailable
    const ms = wall - sample.offset
    if (format(ms)?.offset === sample.offset) candidates.add(ms)
  }
  if (!candidates.size) return { error: 'This local time does not exist. Check the date and time.' }
  if (candidates.size > 1) return { error: 'This local time is ambiguous. Use an explicit UTC offset.' }
  return { ms: [...candidates][0]! }
}
