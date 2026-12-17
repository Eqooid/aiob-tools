import { expect, it } from 'vitest'
import { adjacentFavorite } from './favoriteFocus'

const json = 'json-formatter'
const jwt = 'jwt-decoder'
const base64 = 'base64-converter'
const uuid = 'uuid-generator'

it.each([
  ['first', json, [jwt, uuid], jwt],
  ['middle', jwt, [json, uuid], uuid],
  ['last', uuid, [json, jwt], jwt],
  ['only', json, [], undefined],
] as const)('finds the adjacent star after removing the %s favorite', (_, removed, remaining, expected) => {
  expect(adjacentFavorite(removed, remaining)).toBe(expected)
})

it('skips unavailable neighbors in either direction', () => {
  expect(adjacentFavorite(json, [uuid, base64])).toBe(base64)
  expect(adjacentFavorite(uuid, [json])).toBe(json)
})

it('ignores a stale ID or a row that is still present', () => {
  expect(adjacentFavorite('unknown', [jwt])).toBeUndefined()
  expect(adjacentFavorite(jwt, [json, jwt, uuid])).toBeUndefined()
})
