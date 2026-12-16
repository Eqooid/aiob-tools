import { expect, it } from 'vitest'
import { inspectClaims } from './claims'

it('summarizes registered claims and leaves custom data in the payload', () => {
  const rows = inspectClaims({ iss: 'issuer', sub: 'subject', aud: 'api', jti: 'id', custom: {} }, 100)
  expect(rows.map(row => row.text)).toEqual(['issuer', 'subject', 'api', 'No expiration claim', 'id'])
})

it('lists each audience as text', () => {
  expect(inspectClaims({ aud: ['one', 'two'] }, 0)[0]?.text).toBe('one\ntwo')
})

it.each([{ aud: 3 }, { aud: [1] }, { iss: [] }, { sub: false }, { jti: null }])(
  'reports mistyped registered values %#',
  payload => expect(inspectClaims(payload, 0).some(row => row.warning)).toBe(true),
)

it.each([
  ['exp', 101, 'Not expired'], ['exp', 100, 'Expired'], ['exp', 99, 'Expired'],
  ['exp', 100.125, 'Not expired'], ['nbf', 101, 'Not yet active'],
  ['nbf', 100, 'Not-before time reached'], ['iat', 99, 'Issued'], ['iat', 101, 'Issued in the future'],
] as const)('compares %s at %d in seconds', (key, seconds, expected) => {
  const row = inspectClaims({ [key]: seconds }, 100).find(item => item.key === key)
  expect(row?.text).toBe(expected)
})

it.each([
  [0, '1970-01-01T00:00:00.000Z'],
  [-1, '1969-12-31T23:59:59.000Z'],
  [1.125, '1970-01-01T00:00:01.125Z'],
  [1_700_000_000_000, '+055840-11-08T22:13:20.000Z'],
] as const)('renders %d as seconds without unit guessing', (exp, utc) => {
  expect(inspectClaims({ exp }, 0)[0]).toMatchObject({ utc, local: expect.any(String) })
})

it.each(['100', null, Infinity, NaN, 8.65e12, -8.65e12, false])('handles invalid time %#', exp => {
  expect(inspectClaims({ exp }, 0)[0]).toMatchObject({ text: 'Invalid expiration claim', warning: true })
})

it('reports simultaneous constraints without implying authenticity', () => {
  const rows = inspectClaims({ exp: 1, nbf: 3, iat: 4 }, 2)
  expect(rows.every(row => row.warning)).toBe(true)
  expect(rows.map(row => row.text)).toEqual(['Expired', 'Not yet active', 'Issued in the future'])
})
