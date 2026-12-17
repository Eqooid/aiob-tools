import { afterEach, expect, it, vi } from 'vitest'
import { buildV7, generateBatch } from './uuid'

const v4 = '919108f7-52d1-4320-9bac-f847db4148a8'
const timestamp = 1645557742000
const random = Uint8Array.of(0xfc, 0xc3, 0xd8, 0xc4, 0xdc, 0x0c, 0x0c, 0x07, 0x39, 0x8f)
const v7 = '017f22e2-79b0-7cc3-98c4-dc0c0c07398f'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('matches RFC 9562 Appendix A.6 and leaves source bytes intact', () => {
  const original = random.slice()
  expect(buildV7(timestamp, random)).toBe(v7)
  expect(random).toEqual(original)
})

it('preserves all 74 random bits across the full timestamp range', () => {
  const zero = new Uint8Array(10)
  expect(buildV7(0, zero)).toBe('00000000-0000-7000-8000-000000000000')
  expect(buildV7(2 ** 48 - 1, zero.fill(255))).toBe('ffffffff-ffff-7fff-bfff-ffffffffffff')
})

it('sorts across the 32-bit boundary regardless of randomness', () => {
  const before = buildV7(2 ** 32 - 1, new Uint8Array(10).fill(255))
  const after = buildV7(2 ** 32, new Uint8Array(10))
  expect(before < after).toBe(true)
  expect(parseInt(after.replaceAll('-', '').slice(0, 12), 16)).toBe(2 ** 32)
})

it.each([-1, 1.5, NaN, Infinity, 2 ** 48])('rejects timestamp %s', time => {
  expect(() => buildV7(time, random)).toThrow(RangeError)
})

it('rejects incomplete randomness', () => {
  expect(() => buildV7(timestamp, random.slice(1))).toThrow(RangeError)
})

for (const version of ['v4', 'v7'] as const) {
  it.each([1, 10, 100, 1000])('requests fresh secure data for %i ' + version + ' values', count => {
    vi.spyOn(Date, 'now').mockReturnValue(timestamp)
    const randomUUID = vi.fn(() => v4)
    const getRandomValues = vi.fn((bytes: Uint8Array) => {
      expect(bytes).toHaveLength(10)
      bytes.set(random)
      return bytes
    })
    vi.stubGlobal('crypto', { randomUUID, getRandomValues })
    const batch = generateBatch(version, String(count))
    expect(batch.version).toBe(version)
    expect(batch.values).toEqual(Array(count).fill(version === 'v4' ? v4 : v7))
    expect(randomUUID).toHaveBeenCalledTimes(version === 'v4' ? count : 0)
    expect(getRandomValues).toHaveBeenCalledTimes(version === 'v7' ? count : 0)
  })

  it('fails safely when Web Crypto is unavailable for ' + version, () => {
    vi.stubGlobal('crypto', undefined)
    expect(() => generateBatch(version, '1')).toThrow('Secure UUID generation unavailable.')
  })

  it('aborts the entire ' + version + ' batch on failure', () => {
    vi.spyOn(Date, 'now').mockReturnValue(timestamp)
    const secure = vi.fn().mockReturnValueOnce(version === 'v4' ? v4 : random)
      .mockImplementation(() => { throw new Error('private detail') })
    vi.stubGlobal('crypto', { randomUUID: secure, getRandomValues: secure })
    expect(() => generateBatch(version, '3')).toThrow('Secure UUID generation unavailable.')
    expect(secure).toHaveBeenCalledTimes(2)
  })
}

it.each(['', ' ', '0', '-1', '1.2', '2.0', '1001', '1e2', '0x10', 'abc', '1 '])(
  'rejects quantity %j before generation',
  quantity => {
    const randomUUID = vi.fn()
    vi.stubGlobal('crypto', { randomUUID })
    expect(() => generateBatch('v4', quantity)).toThrow(RangeError)
    expect(randomUUID).not.toHaveBeenCalled()
  },
)
