import { afterEach, expect, it, vi } from 'vitest'
import { csv, download, filename, plain } from './export-links'
import type { Link } from './links'

const link: Link = {
  position: 1, text: 'Résumé, "one"\nsecond', url: 'https://example.test/?a=2&a=1#x', originalHref: '?a=2&a=1#x',
  category: 'Internal', hostname: 'example.test', protocol: 'https:', target: null, rel: '', download: '', truncated: false,
}
const links = [link, { ...link, position: 2, text: '', download: null, truncated: true, url: 'https://example.test/b' }]

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('uses one complete URL per line in document order without a trailing newline', () => {
  expect(plain(links)).toBe('https://example.test/?a=2&a=1#x\nhttps://example.test/b')
  expect(plain([])).toBe('')
})

it('exports fixed columns, quotes, multiline text, empty attributes and truncation flags', () => {
  expect(csv(links)).toBe([
    'Position,Text,URL,Original href,Classification,Protocol,Hostname,Target,Rel,Download,Download filename,Metadata truncated',
    '"1","Résumé, ""one""\nsecond","https://example.test/?a=2&a=1#x","?a=2&a=1#x","Internal","https:","example.test","","","Yes","","No"',
    '"2","","https://example.test/b","?a=2&a=1#x","Internal","https:","example.test","","","No","","Yes"',
  ].join('\r\n'))
})

it.each(['=', '+', '-', '@', '\t', '\r', '\n', '  =', ' \u0000\u200B@', ' \t'])('neutralizes %j across untrusted fields only for CSV', prefix => {
  const value = prefix + 'test,"x"'
  const row = Object.freeze({ ...link, text: value, originalHref: value, rel: value, target: value, download: value })
  expect(csv([row]).split("\"'" + prefix + 'test,""x"""')).toHaveLength(6)
  expect(row.originalHref).toBe(value)
  expect(plain([row])).toBe(link.url)
})

it('keeps filenames independent of page data', () => {
  expect(filename('CSV', new Date('2026-12-26T14:30:00Z'))).toBe('aiob-links-20261226-143000.csv')
})

it.each(['TXT', 'CSV'] as const)('requests a local %s download and releases its Blob URL', async format => {
  vi.useFakeTimers()
  const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:local')
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  const anchor = { href: '', download: '', click: vi.fn() }
  vi.stubGlobal('document', { createElement: () => anchor })
  download(links, format)
  expect(anchor.href).toBe('blob:local')
  expect(anchor.click).toHaveBeenCalledOnce()
  expect(anchor.download.endsWith('.' + format.toLowerCase())).toBe(true)
  const file = create.mock.calls[0]![0] as Blob
  expect(await file.text()).toBe(format === 'TXT' ? plain(links) : csv(links))
  expect(revoke).not.toHaveBeenCalled()
  vi.runAllTimers()
  expect(revoke).toHaveBeenCalledExactlyOnceWith('blob:local')
})
