import { describe, expect, it } from 'vitest'
import { execute } from './engine'
import { initial, limits, summary, toggle, validate, values } from './regex'

function run(pattern: string, text: string, flags = 'g', replacement?: string) {
  const result = execute({ pattern, text, flags, mode: replacement === undefined ? 'Match' : 'Replace',
    replacement: replacement ?? '' })
  if ('error' in result) throw Error(result.error)
  return result
}

describe('ECMAScript matching', () => {
  it('copies the matched text in order and honors the absence of g', () => {
    const text = 'Order 123 costs 450 and contains 6 items.'
    expect(values(text, run('\\d+', text).matches)).toBe('123\n450\n6')
    expect(values(text, run('\\d+', text, '').matches)).toBe('123')
  })

  it.each([
    ['hello', 'Hello HELLO hello', 'gi', 'Hello\nHELLO\nhello'],
    ['^abc$', '123\nabc\n123', 'gm', 'abc'],
    ['a.b', 'a\nb', 's', 'a\nb'],
    ['\\d+', '123 456', 'gy', '123'],
    ['\\d+', ' 123', 'y', ''],
    ['\\./ \t', 'a./ \tb', 'g', './ \t'],
    ['<.*?>', '<script>alert("test")</script>', 'g', '<script>\n</script>'],
  ])('matches %s with %s and flags %s', (pattern, text, flags, expected) => {
    expect(values(text, run(pattern, text, flags).matches)).toBe(expected)
  })

  it('reports UTF-16 offsets in Unicode mode', () => {
    expect(run('.', 'A😀B', 'gu').matches.map(m => [m.start, m.end - m.start])).toEqual([[0, 1], [1, 2], [3, 1]])
  })

  it('distinguishes missing, empty and nested captures across matches', () => {
    const { matches } = run('(?<word>(a)?b)()', 'ab b')
    expect(matches).toEqual([
      { start: 0, end: 2, captures: ['ab', 'a', ''], named: [['word', 'ab']] },
      { start: 3, end: 4, captures: ['b', undefined, ''], named: [['word', 'b']] },
    ])
  })

  it.each([
    ['^', 'abc', 'g', [0]], ['$', 'abc', 'g', [3]], ['a*', '', 'g', [0]],
    ['(?=a)', 'aaa', 'g', [0, 1, 2]], ['\\b', 'a b', 'g', [0, 1, 2, 3]],
    ['(?:)', '😀', 'g', [0, 1, 2]], ['(?:)', '😀', 'guy', [0, 2]],
  ] as const)('advances empty %s matches on "%s" with %s', (pattern, text, flags, indexes) => {
    expect(run(pattern, text, flags).matches.map(m => [m.start, m.end])).toEqual(indexes.map(i => [i, i]))
  })

  it('separates no matches from invalid expressions', () => {
    expect(summary(run('x', 'abc'))).toBe('No matches')
    expect(execute({ ...initial, pattern: '[abc' })).toMatchObject({ field: 'pattern', error: expect.any(String) })
  })

  it('orders flag toggles and rejects unsupported or duplicate flags', () => {
    expect(toggle(toggle('gy', 'i'), 'g')).toBe('iy')
    for (const flags of ['gg', 'd', 'v']) expect(validate({ ...initial, flags })).toHaveProperty('field', 'pattern')
  })
})

describe('replacement compatibility', () => {
  it.each([
    ['a', 'aba', '', 'x'], ['a', 'aba', 'g', ''], ['z', 'aba', 'g', 'x'],
    ['(\\w+) (\\w+)', 'John Smith', 'g', '$2, $1'],
    ['(?<id>a)?b', 'ab b', 'g', '$<id> $1 $<missing>'],
    ['(b)', 'abca', 'g', "$$ $& $' $` $0 $00 $01 $10 $99 $<name>"],
    ['^', 'abc\ndef', 'gm', 'start\n'], ['a', 'aa a', 'gy', 'b'],
    ['(?:)', 'A😀B', 'gu', '_'], ['(?<=([ab]))c', 'acbc', 'g', '$1'],
  ])('agrees with native replace for %s on "%s" with %s and "%s"', (pattern, text, flags, replacement) => {
    expect(run(pattern, text, flags, replacement).output).toBe(text.replace(new RegExp(pattern, flags), replacement))
  })
})

describe('execution budgets', () => {
  it.each(['pattern', 'text', 'replacement'] as const)('checks the exact %s boundary', field => {
    const draft = { ...initial, mode: 'Replace' as const, [field]: 'a'.repeat(limits[field]) }
    expect(validate(draft)).toBeUndefined()
    expect(execute({ ...draft, [field]: draft[field] + 'a' })).toHaveProperty('field', field)
  })

  it('only warns on actual truncation and still replaces beyond the highlight limit', () => {
    const text = 'a'.repeat(limits.matches)
    expect(summary(run('.', text))).toBe('1,000 matches')
    const result = run('.', text + 'a', 'g', 'b')
    expect(summary(result)).toBe('Showing the first 1,000 matches.')
    expect(result.matches).toHaveLength(limits.highlights)
    expect(result.output).toBe('b'.repeat(text.length + 1))
  })

  it('counts named and numbered capture slots even when empty', () => {
    const text = 'a'.repeat(1000)
    expect(run('(?<n>)()()()a', text).limit).toBeUndefined()
    const result = run('(?<n>)()()()()a', text)
    expect(summary(result)).toBe('Capture limit reached. Showing 833 complete matches.')
  })

  it('bounds overlapping capture payloads at whole match boundaries', () => {
    const text = 'x'.repeat(limits.captureText / 5)
    expect(run('(((((.*)))))', text, '').limit).toBeUndefined()
    expect(run('(((((.*)))))', text + 'x', '')).toEqual({ matches: [], limit: 'captures' })
  })

  it('accepts exactly the output limit and rejects an oversized final suffix', () => {
    const template = 'x'.repeat(limits.replacement)
    const text = 'a'.repeat(limits.output / template.length)
    expect(run('a', text, 'g', template).output).toHaveLength(limits.output)
    expect(() => run('a', text + '!', 'g', template)).toThrow(/output exceeds/)
  })

  it.each(["$`", "$'", '$1'])('rejects amplification via %s without partial output', token => {
    expect(() => run('x(a+)x', 'x'.repeat(1501) + 'a'.repeat(1500) + 'x'.repeat(1501), 'g', token.repeat(1000))).toThrow(/output exceeds/)
  })
})
