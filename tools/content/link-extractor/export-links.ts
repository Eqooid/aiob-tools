import { cell, exportName, saveFile, type Format } from '../../../lib/export-file'
import type { Link } from './links'

export type { Format }

export function plain(links: Link[]) {
  return links.map(link => link.url).join('\n')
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

export function filename(format: Format, now = new Date()) {
  return exportName('links', format, now)
}

export function download(links: Link[], format: Format) {
  saveFile('links', format, format === 'CSV' ? csv(links) : plain(links))
}
