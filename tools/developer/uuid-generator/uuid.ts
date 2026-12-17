import type { OutputFormat, Presentation } from './format'
import { generateV4 } from './v4'

export type Version = 'v4' | 'v7'
type Batch = { version: Version; values: readonly string[] }
export type UuidWorkspace = Presentation & {
  version: Version
  quantity: string
  outputFormat: OutputFormat
  batch?: Batch
}

export const initialWorkspace: UuidWorkspace = {
  version: 'v4', quantity: '1', uppercase: false, hyphens: true, braces: false, outputFormat: 'plain',
}

export function buildV7(timestamp: number, random: Uint8Array) {
  if (!Number.isInteger(timestamp) || timestamp < 0 || timestamp >= 2 ** 48) {
    throw new RangeError('Invalid UUID v7 timestamp.')
  }
  if (random.length !== 10) throw new RangeError('UUID v7 requires 10 random bytes.')

  // Twelve hex digits retain all 48 timestamp bits, most significant first.
  const time = timestamp.toString(16).padStart(12, '0')
  const tail = Array.from(random, (byte, index) => {
    if (index === 0) byte = (byte & 0x0f) | 0x70
    if (index === 2) byte = (byte & 0x3f) | 0x80
    return byte.toString(16).padStart(2, '0')
  }).join('')
  return [time.slice(0, 8), time.slice(8), tail.slice(0, 4), tail.slice(4, 8), tail.slice(8)].join('-')
}

export function generateBatch(version: Version, quantity: string): Batch {
  const count = Number(quantity)
  if (!/^\d+$/.test(quantity) || count < 1 || count > 1000) {
    throw new RangeError('Enter a whole number from 1 to 1,000.')
  }

  const values = Array.from({ length: count }, () => {
    if (version === 'v4') {
      const value = generateV4()
      if (value) return value
    } else {
      try {
        return buildV7(Date.now(), crypto.getRandomValues(new Uint8Array(10)))
      } catch {
        // Report only a controlled message for clock and Web Crypto failures.
      }
    }
    throw new Error('Secure UUID generation unavailable.')
  })
  return { version, values }
}
