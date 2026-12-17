export type Presentation = { uppercase: boolean; hyphens: boolean; braces: boolean }
export type OutputFormat = 'plain' | 'json' | 'comma' | 'sql'

export function formatUuid(value: string, { uppercase, hyphens, braces }: Presentation) {
  let text = hyphens ? value : value.replaceAll('-', '')
  if (uppercase) text = text.toUpperCase()
  return braces ? '{' + text + '}' : text
}

export function serialize(values: readonly string[], format: OutputFormat) {
  if (format === 'json') return JSON.stringify(values, null, 2)
  if (!values.length) return ''
  if (format === 'sql') return "(\n  '" + values.join("',\n  '") + "'\n)"
  return values.join(format === 'comma' ? ',' : '\n')
}
