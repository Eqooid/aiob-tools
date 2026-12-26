import { expect, it, vi } from 'vitest'
import { add, edit, generate, parse, remove } from './url-parser'

const base = 'https://example.com'
function read(input: string) {
  const { source } = parse(input)
  expect(source).toBeDefined()
  return source!
}

it.each([
  ['http://localhost:3000', 'localhost', '3000', '/'],
  ['https://localhost:5001/api', 'localhost', '5001', '/api'],
  ['http://127.0.0.1:8080', '127.0.0.1', '8080', '/'],
  ['http://192.168.1.100:8080', '192.168.1.100', '8080', '/'],
  ['http://[::1]:3000', '[::1]', '3000', '/'],
  ['https://API.EXAMPLE.COM:443/orders', 'api.example.com', '', '/orders'],
  ['http://example.com:80', 'example.com', '', '/'],
  ['https://例え.テスト/検索', 'xn--r8jz45g.xn--zckzah', '', '/%E6%A4%9C%E7%B4%A2'],
  [base + '/%2f', 'example.com', '', '/%2f'],
])('normalizes only inspected properties for %s', (input, hostname, port, path) => {
  const source = read(input)
  expect(source.components).toMatchObject({ Hostname: hostname, Port: port, Pathname: path })
  expect(generate(source, source.rows).output).toBe(input)
})

it('inspects the original URL independently of edits and keeps credentials out of components', () => {
  const input = 'https://USER:SECRET@api.example.com:8443/v1/orders?page=2&limit=20#result'
  const source = read(input)
  expect(source.credentials).toBe(true)
  expect(source.components).toEqual({
    Protocol: 'https:', Origin: 'https://api.example.com:8443', Host: 'api.example.com:8443',
    Hostname: 'api.example.com', Port: '8443', Pathname: '/v1/orders', 'Query String': '?page=2&limit=20', Fragment: '#result',
  })
  expect(generate(source, edit(source.rows, 0, 'value', '3')).output).toBe(input.replace('page=2', 'page=3'))
  expect(source.input).toBe(input)
})

it.each(['', '  ', '\n\t'])('keeps empty input quiet %#', value => expect(parse(value)).toEqual({ error: '' }))

it.each(['example.com', 'www.example.com/path', '/api', '../orders', '//example.com', 'file:///local',
  'javascript:alert(1)', 'data:text/plain,hello', 'blob:https://example.com/id', 'chrome://settings',
  'chrome-extension://id/page', 'edge://settings', 'ftp://example.com', 'mailto:user@example.com',
  'http:example.com', 'http:/example.com', 'https:///example.com', 'https://', 'https://?q=1',
  'https://:443/path', 'https://example.com:65536', 'https://example.com:', 'https://example.com:abc',
  'http://[::1', 'https://user@@host', 'https://host\\path', 'https://ex\nample.com', 'https://host/\ud800',
])('rejects unsupported or misleading input %# without disclosing it', input => {
  const result = parse(input + '#SYNTHETIC')
  expect(result.source).toBeUndefined()
  expect(result.error).toBeTruthy()
  expect(result.error).not.toContain('SYNTHETIC')
})

it.each(['', '/', '?', '#', '?#', '/path?#section', '/?flag', '/?a=1&a=2', '/?q=hello+world',
  '/search?q=hello%20world', '/?q=C%23%20%26%20.NET', '/?value=%2f', '/?&&a=1&&b=&', '/?&&',
  '/#/orders?status=pending',
])('preserves original delimiters and raw representations for %s', suffix => {
  const source = read(base + suffix)
  expect(generate(source, [...source.rows]).output).toBe(base + suffix)
  expect(generate(source, add(source.rows)).output).toBe(base + suffix)
})

it.each([
  ['name=', 'name', ''], ['flag', 'flag', ''], ['=value', '', 'value'], ['=', '', ''],
  ['x=a=b=c', 'x', 'a=b=c'], ['a%26b=a%3Db', 'a&b', 'a=b'], ['q=%23%3F', 'q', '#?'],
  ['q=a%2Bb', 'q', 'a+b'], ['name=John+Doe', 'name', 'John Doe'], ['name=John%20Doe', 'name', 'John Doe'],
  ['a+b=%252F', 'a b', '%2F'], ['名前=世界', '名前', '世界'], ['%C3%A9=%F0%9F%8C%8D', 'é', '🌍'],
  ['returnUrl=%2Forders%3Fstatus%3Dpending', 'returnUrl', '/orders?status=pending'],
])('decodes form data once for %s', (segment, key, value) => {
  expect(read(base + '?' + segment).rows).toMatchObject([{ key, value }])
})

it.each([
  ['/search?q=hello%20world&page=1', 1, '2', '/search?q=hello%20world&page=2'],
  ['/?flag&tag=a&tag=b', 2, 'c', '/?flag&tag=a&tag=c'],
  [':443/path?value=%2f&page=1#result', 1, '3', ':443/path?value=%2f&page=3#result'],
  ['/?broken=%ZZ&page=1', 1, '2', '/?broken=%ZZ&page=2'],
  ['/?&x=1&&q=b&', 3, 'c', '/?&x=1&&q=c&'],
  ['/?q=1', 0, 'a+b &?#=%2F', '/?q=a%2Bb+%26%3F%23%3D%252F'],
  ['/?flag', 0, 'yes', '/?flag=yes'],
  ['/?%71=%2f', 0, 'x', '/?%71=x'],
])('updates only the intended occurrence in %s', (before, id, value, after) => {
  const source = read(base + before)
  const changed = edit(source.rows, id, 'value', value)
  expect(generate(source, changed).output).toBe(base + after)
  expect(generate(source, edit(changed, id, 'value', source.rows.find(row => row.id === id)!.value)).output).toBe(base + before)
})

it.each([
  ['/#/orders?status=pending', '/?page=2#/orders?status=pending'], ['?', '?page=2'], ['?#', '?page=2#'],
  ['', '?page=2'], ['?page=1', '?page=1&page=2'], ['?flag&', '?flag&&page=2'],
])('appends before the fragment in %s', (suffix, expected) => {
  const source = read(base + suffix)
  const rows = add(source.rows)
  const id = rows.at(-1)!.id
  expect(generate(source, edit(edit(rows, id, 'key', 'page'), id, 'value', '2')).output).toBe(base + expected)
})

it('retains raw casing, default port, path, space padding and untouched values', () => {
  const input = '  HTTPS://Example.Com:443/%2f?tag=%2f&tag=%2f#%3f \n'
  const source = read(input)
  expect(generate(source, edit(source.rows, 1, 'key', 'a b')).output).toBe(input.replace('&tag=', '&a+b='))
  expect(generate(source, source.rows).output).toBe(input)
})

it.each([
  [0, 'tag=b&tag=c'], [1, 'tag=a&tag=c'], [2, 'tag=a&tag=b'],
])('removes just occurrence %i', (id, expected) => {
  const source = read(base + '/?tag=a&tag=b&tag=c')
  const rows = remove(source.rows, id)
  expect(generate(source, rows).output).toBe(base + '/?' + expected)
  expect(rows.map(r => r.id)).toEqual([0, 1, 2].filter(i => i !== id))
  expect(new Set(add(rows).map(r => r.id)).size).toBe(3)
})

it('removes the final query and resets the exact original', () => {
  const source = read(base + '/orders?page=1#result')
  expect(generate(source, remove(source.rows, 0)).output).toBe(base + '/orders#result')
  expect(generate(source, source.rows).output).toBe(source.input)
})

it.each(['%ZZ', '%2', '%', '%E0%A4%A', '%FF', 'x+%ZZ'])('preserves malformed fields until corrected %#', raw => {
  const source = read(base + '?' + raw + '=' + raw + '&ok=yes')
  expect(source.rows[0]).toMatchObject({ key: raw, value: raw, original: { key: { malformed: true }, value: { malformed: true } } })
  expect(generate(source, edit(source.rows, 1, 'value', 'no')).output).toBe(source.input.replace('yes', 'no'))
  expect(generate(source, edit(source.rows, 0, 'value', 'fixed')).output).toBe(base + '?' + raw + '=fixed&ok=yes')
})

it('rejects lossy Unicode replacement during editing', () => {
  const source = read(base + '?q=1')
  expect(generate(source, edit(source.rows, 0, 'value', '\ud800')).error).toMatch(/Unicode/)
})

it('keeps tokens and HTML as local text', () => {
  const request = vi.spyOn(globalThis, 'fetch')
  try {
    const source = read(base + '/reset?token=SYNTHETIC&code=TEST&html=%3Cscript%3E')
    expect(source.rows.map(r => r.value)).toEqual(['SYNTHETIC', 'TEST', '<script>'])
    expect(generate(source, edit(source.rows, 2, 'value', '<b>')).output).toBe(base + '/reset?token=SYNTHETIC&code=TEST&html=%3Cb%3E')
    expect(request).not.toHaveBeenCalled()
  } finally {
    request.mockRestore()
  }
})

it.each([0, 10, 100, 500])('preserves %i repeated parameters without truncating', count => {
  const input = base + (count ? '?' + Array.from({ length: count }, (_, i) => 'tag=' + i).join('&') : '')
  const source = read(input)
  expect(source.rows).toHaveLength(count)
  expect(generate(source, add(source.rows)).output).toBe(input)
  if (count) expect(generate(source, edit(source.rows, count - 1, 'value', 'last')).output).toMatch(/tag=last$/)
})

it('preserves CRLF when a textarea supplies LF after typing on the second line', () => {
  const source = read(base + '/?q=a%0D%0Ab')
  expect(source.rows[0]?.value).toBe('a\r\nb')
  const rows = edit(source.rows, 0, 'value', 'a\nbc')
  expect(generate(source, rows).output).toBe(base + '/?q=a%0D%0Abc')
})

it.each([
  ['a%0Ab', 'a\nbc', 'a%0Abc'],
  ['a%0Db', 'a\nbc', 'a%0Dbc'],
  ['a%0D%0Ab%0Ac', 'a\nb\ncd', 'a%0Ab%0Acd'],
  ['a%0D%0Ab%0Dc', 'a\nb\ncd', 'a%0Ab%0Acd'],
  ['a%0Db%0Ac', 'a\nb\ncd', 'a%0Ab%0Acd'],
  ['abc', 'a\nbc', 'a%0Abc'],
  ['', 'a\rb\r\nc', 'a%0Ab%0Ac'],
  ['a%0D%0Ab%0D%0Ac', 'a\nx\nb\nc', 'a%0D%0Ax%0D%0Ab%0D%0Ac'],
  ['a%0D%0Ab', 'ab', 'ab'],
  ['a%0D%0Ab', '', ''],
  ['a%0D%0Ab', 'a\n\nb', 'a%0D%0A%0D%0Ab'],
  ['%0Da%0D', '\r\nb\n\n', '%0Db%0D%0D'],
  ['%0Aa%0A', '\rb\r\n', '%0Ab%0A'],
  ['%0D%0Aa%0D%0A', '\r\nb\rc\n', '%0D%0Ab%0D%0Ac%0D%0A'],
  ['a%0D%0Ab', '%0D%0A\n +&=#?é', '%250D%250A%0D%0A+%2B%26%3D%23%3F%C3%A9'],
  ['a%0Db', 'https://test.example/?x=%2F\nok', 'https%3A%2F%2Ftest.example%2F%3Fx%3D%252F%0Dok'],
])('serializes multiline textarea edits without accumulating carriage returns %#', (raw, text, expected) => {
  const source = read(base + '/?q=' + raw)
  const rows = edit(source.rows, 0, 'value', text)
  expect(generate(source, rows).output).toBe(base + '/?q=' + expected)
  expect(generate(source, edit(rows, 0, 'value', rows[0]!.value)).output).toBe(base + '/?q=' + expected)
})

it.each(['a%0d%0ab', 'a%0D%0ab%0Ac', 'a%0db%0D%0Ac', 'a%0db%0ac'])(
  'restores the original decoded and raw field after a logical reversal %#', raw => {
    const source = read(base + ':443/%2f?q=' + raw + '&flag&&x=&x=a+b%20%2B%23%C3%A9#%3f')
    const value = source.rows[0]!.value
    const logical = value.replace(/\r\n?/g, '\n')
    const changed = edit(source.rows, 0, 'value', logical + 'c')
    expect(generate(source, changed).output).not.toBe(source.input)
    const restored = edit(changed, 0, 'value', logical)
    expect(restored[0]?.value).toBe(value)
    expect(generate(source, restored).output).toBe(source.input)
    expect(generate(source, edit(restored, 3, 'value', '2')).output).toBe(source.input.replace('x=&', 'x=2&'))
    expect(generate(source, source.rows).output).toBe(source.input)
  })

it('tracks conventions independently across keys, values and duplicate occurrences', () => {
  const source = read(base + '/?a%0d%0ab=x%0ay&tag=c%0Dd&tag=e%0D%0Af')
  let rows = edit(source.rows, 0, 'key', 'a\nbc')
  expect(generate(source, rows).output).toBe(base + '/?a%0D%0Abc=x%0ay&tag=c%0Dd&tag=e%0D%0Af')
  rows = edit(rows, 0, 'value', 'x\nyz')
  rows = edit(rows, 1, 'value', 'c\nd!')
  expect(generate(source, rows).output).toBe(base + '/?a%0D%0Abc=x%0Ayz&tag=c%0Dd%21&tag=e%0D%0Af')
  rows = edit(remove(rows, 0), 2, 'value', 'ef')
  expect(generate(source, rows).output).toBe(base + '/?tag=c%0Dd%21&tag=ef')
  rows = edit(rows, 2, 'value', 'e\nfx')
  expect(rows[1]?.value).toBe('e\r\nfx')
  expect(generate(source, rows).output).toBe(base + '/?tag=c%0Dd%21&tag=e%0D%0Afx')
})

it('keeps an untouched key raw and uses LF for new keys and values', () => {
  const source = read(base + '/?a%0db=x%0D%0Ay')
  let rows = add(edit(source.rows, 0, 'value', 'x\nz'))
  rows = edit(edit(rows, 1, 'key', 'b\rc'), 1, 'value', 'd\r\ne')
  expect(generate(source, rows).output).toBe(base + '/?a%0db=x%0D%0Az&b%0Ac=d%0Ae')
})

it.each(['%ZZ', '%E0%A4%A', '%FF'])('never infers line endings from malformed fields %#', raw => {
  const source = read(base + '/?broken=%0D%0A' + raw + '&q=a%0D%0Ab')
  const rows = edit(source.rows, 1, 'value', 'a\nbc')
  expect(generate(source, rows).output).toBe(source.input + 'c')
  expect(generate(source, edit(rows, 0, 'value', 'fixed\nnow')).output).toBe(base + '/?broken=fixed%0Anow&q=a%0D%0Abc')
  expect(generate(source, edit(rows, 1, 'value', 'SECRET\n\ud800'))).toEqual({
    error: 'A query parameter contains invalid Unicode characters.',
  })
})

it('preserves a long nested redirect', () => {
  const nested = base + '/path'.repeat(8000) + '?q=%23'
  const source = read(base + '?redirect=' + encodeURIComponent(nested) + '&a=1')
  expect(source.rows[0]?.value).toBe(nested)
  expect(generate(source, edit(source.rows, 1, 'key', 'b')).output).toBe(source.input.replace('&a=', '&b='))
})
