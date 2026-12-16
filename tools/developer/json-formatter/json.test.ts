import { expect, it } from 'vitest'
import { formatJson, minifyJson, validateJson } from '../../../lib/json'

it.each([
  ['{"a":1}', '{\n  "a": 1\n}'],
  ['{"a":{"b":2}}', '{\n  "a": {\n    "b": 2\n  }\n}'],
  ['[true,false,null]', '[\n  true,\n  false,\n  null\n]'],
  ['[[],[{},1]]', '[\n  [],\n  [\n    {},\n    1\n  ]\n]'],
  ['{"a":[1,"b"]}', '{\n  "a": [\n    1,\n    "b"\n  ]\n}'],
  ['{}', '{}'],
  ['[]', '[]'],
  ['true', 'true'],
  ['false', 'false'],
  ['null', 'null'],
  ['-12.50E+3', '-12.50E+3'],
  ['"你好 🌎"', '"你好 🌎"'],
])('formats %s consistently and reversibly', (compact, pretty) => {
  expect(validateJson(compact)).toEqual({ ok: true })
  const formatted = { ok: true, output: pretty }
  expect(formatJson(compact)).toEqual(formatted)
  expect(formatJson(pretty)).toEqual(formatted)
  expect(minifyJson(pretty)).toEqual({ ok: true, output: compact })
  expect(minifyJson(compact)).toEqual({ ok: true, output: compact })
})

it('removes only insignificant whitespace', () => {
  const input = ' \r\n { "a" \t: [\n {  }, [ ], " a  b ", "x\\ty" ] }\n'
  expect(minifyJson(input)).toEqual({ ok: true, output: '{"a":[{},[]," a  b ","x\\ty"]}' })
})

it.each([
  ['id', '9007199254740993'],
  ['amount', '0.12345678901234567890123456789'],
  ['value', '1e400'],
  ['value', '-0'],
  ['text', '"a  b : { } [ ] ,"'],
  ['text', '"\\u0061\\u00FF"'],
  ['text', '"a \\"quote\\" and \\\\"'],
  ['html', '"<img src=x onerror=alert(1)>"'],
  ['script', '"<script>throw 1</script>"'],
])('preserves the exact %s token %s', (key, token) => {
  const compact = '{"' + key + '":' + token + '}'
  const pretty = '{\n  "' + key + '": ' + token + '\n}'
  expect(formatJson(compact)).toEqual({ ok: true, output: pretty })
  expect(minifyJson(pretty)).toEqual({ ok: true, output: compact })
})

it.each([
  ['{"a":1,"a":2}', '{\n  "a": 1,\n  "a": 2\n}'],
  ['{"10":"first","2":"second"}', '{\n  "10": "first",\n  "2": "second"\n}'],
])('keeps member order and duplicates in %s', (compact, pretty) => {
  expect(formatJson(compact)).toEqual({ ok: true, output: pretty })
  expect(minifyJson(pretty)).toEqual({ ok: true, output: compact })
})

it('treats prototype-related keys as plain data', () => {
  const input = '{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}}}'
  const result = formatJson(input)
  expect(result.ok && minifyJson(result.output)).toEqual({ ok: true, output: input })
  expect(Object.prototype).not.toHaveProperty('polluted')
})

it.each(['', ' \n\t '])('prompts for empty input %j', input => {
  expect(validateJson(input)).toEqual({ ok: false, error: 'Enter JSON to continue.' })
})

it.each([
  '{', '[1', '[1,]', '{"a":1,}', '"\\x"', "'value'", '{a:1}', '// comment\n{}',
  '/* comment */[]', 'NaN', 'Infinity', '1 2', '"a\tb"', '01', '\u00a0true', 'secret-value',
])('rejects invalid syntax %j without leaking excerpts', input => {
  for (const action of [validateJson, formatJson, minifyJson]) {
    const result = action(input)
    expect(result).toMatchObject({ ok: false, error: expect.stringMatching(/^Invalid JSON/) })
    if (!result.ok) expect(result.error).not.toContain('secret-value')
  }
})

it('limits indentation growth while keeping minification available', () => {
  const input = '['.repeat(4000) + ']'.repeat(4000)
  expect(formatJson(input)).toMatchObject({ ok: false, error: expect.stringContaining('indentation') })
  expect(minifyJson(input)).toEqual({ ok: true, output: input })
})

it.each([100_000, 1_000_000])('round trips an array of roughly %i bytes', size => {
  const item = '{"id":9007199254740993,"text":"a b","active":true}'
  const input = '[' + Array(Math.floor(size / (item.length + 1))).fill(item).join(',') + ']'
  const formatted = formatJson(input)
  expect(formatted.ok && minifyJson(formatted.output)).toEqual({ ok: true, output: input })
})
