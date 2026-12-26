import type { Link } from './links'

export function plain(links: Link[]) {
  return links.map(link => link.url).join('\n')
}

function cell(value: string) {
  // Quote before CSV escaping so spreadsheets treat potentially executable cells as text.
  const prefix = /^[\s\p{Cc}\p{Cf}]*[=+\-@\t\r\n]/u.test(value) ? "'" : ''
  return '"' + prefix + value.replaceAll('"', '""') + '"'
}

export function csv(links: Link[]) {
  const rows = ['Position,Text,URL,Original href,Classification,Protocol,Hostname,Target,Rel,Download,Download filename,Metadata truncated']
  for (const link of links) {
    rows.push([String(link.position), link.text, link.url, link.originalHref, link.category, link.protocol,
      link.hostname, link.target ?? '', link.rel ?? '', link.download === null ? 'No' : 'Yes',
      link.download ?? '', link.truncated ? 'Yes' : 'No'].map(cell).join(','))
  }
  return rows.join('\r\n')
}

export type Format = 'TXT' | 'CSV'

export function filename(format: Format, now = new Date()) {
  const stamp = now.toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-')
  return 'aiob-links-' + stamp + '.' + format.toLowerCase()
}

export function download(links: Link[], format: Format) {
  const file = format === 'CSV'
    ? new Blob(['\uFEFF', csv(links)], { type: 'text/csv;charset=utf-8' })
    : new Blob([plain(links)], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(file)
  try {
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename(format)
    anchor.click()
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 30_000)
  }
}
