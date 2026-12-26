import { limits } from './regex'

type Token = string | number | { name: string } | { side: 'before' | 'after' }

// Resolve replacement references once using the capture layout of the first match.
function tokens(template: string, first: RegExpExecArray) {
  const parts: Token[] = []
  const references = first.groups ? /\$(?:[$&`']|\d\d?|<[^>]*>)/g : /\$(?:[$&`']|\d\d?)/g
  let cursor = 0
  for (const found of template.matchAll(references)) {
    const [token] = found
    if (cursor < found.index) parts.push(template.slice(cursor, found.index))
    cursor = found.index + token.length
    switch (token[1]) {
      case '$': parts.push('$'); break
      case '&': parts.push(0); break
      case '`': parts.push({ side: 'before' }); break
      case "'": parts.push({ side: 'after' }); break
      case '<': parts.push({ name: token.slice(2, -1) }); break
      default: {
        let index = Number(token.slice(1))
        // $12 can mean capture 1 followed by a literal 2.
        if (index >= first.length && token.length === 3) {
          index = Number(token[1])
          cursor--
        }
        parts.push(index > 0 && index < first.length ? index : template.slice(found.index, cursor))
      }
    }
  }
  if (cursor < template.length) parts.push(template.slice(cursor))
  return parts
}

export function replacement(text: string, template: string) {
  let parts: Token[] | undefined
  let cursor = 0
  let output = ''

  function append(value: string, start = 0, end = value.length) {
    // Check range lengths before slicing, especially for repeated prefix and suffix references.
    if (end - start > limits.output - output.length) return false
    output += value.slice(start, end)
    return true
  }

  function write(match: RegExpExecArray) {
    if (!append(text, cursor, match.index)) return false
    cursor = match.index + match[0].length
    parts ??= tokens(template, match)
    for (const token of parts) {
      if (typeof token === 'string') {
        if (!append(token)) return false
      } else if (typeof token === 'number') {
        if (!append(match[token] ?? '')) return false
      } else if ('name' in token) {
        if (!append(match.groups?.[token.name] ?? '')) return false
      } else if (token.side === 'before') {
        if (!append(text, 0, match.index)) return false
      } else if (!append(text, cursor)) return false
    }
    return true
  }

  return { write, finish: () => append(text, cursor) ? output : undefined }
}
