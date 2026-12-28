export function cell(value: string) {
  // Quote before CSV escaping so spreadsheets treat potentially executable cells as text.
  const prefix = /^[\s\p{Cc}\p{Cf}]*[=+\-@\t\r\n]/u.test(value) ? "'" : ''
  return '"' + prefix + value.replaceAll('"', '""') + '"'
}

export type Format = 'TXT' | 'CSV'

export function exportName(kind: 'links' | 'images', format: Format, now = new Date()) {
  const stamp = now.toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-')
  return 'aiob-' + kind + '-' + stamp + '.' + format.toLowerCase()
}

export function saveFile(kind: 'links' | 'images', format: Format, content: string) {
  const file = format === 'CSV'
    ? new Blob(['\uFEFF', content], { type: 'text/csv;charset=utf-8' })
    : new Blob([content], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(file)
  try {
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = exportName(kind, format)
    anchor.click()
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 30_000)
  }
}
