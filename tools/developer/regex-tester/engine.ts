import { limits, validate, type Draft, type Failure, type Outcome, type Result } from './regex'
import { replacement } from './replacement'

const overflow: Failure = { field: 'replacement', error: 'Replacement output exceeds 1,000,000 UTF-16 code units.' }

function* iterate(expression: RegExp, text: string) {
  if (expression.global) {
    // Native iteration advances empty matches by a Unicode code point with u, otherwise by a code unit.
    yield* text.matchAll(expression)
  } else {
    const first = expression.exec(text)
    if (first) yield first
  }
}

// Worker entry point. Keep RegExp construction and iteration out of the dashboard bundle.
export function execute(draft: Draft): Outcome {
  const invalid = validate(draft)
  if (invalid) return invalid
  const { pattern, flags, text, mode } = draft
  const result: Result = { matches: [] }
  if (!pattern) return result
  let expression: RegExp
  try {
    expression = new RegExp(pattern, flags)
  } catch {
    return { field: 'pattern', error: 'Invalid expression. Check the pattern and selected flags.' }
  }

  const preview = mode === 'Replace' ? replacement(text, draft.replacement) : undefined
  let slots = limits.captures
  let remaining = limits.captureText
  for (const match of iterate(expression, text)) {
    if (preview && !preview.write(match)) return overflow
    if (result.limit) continue
    if (result.matches.length === limits.matches) {
      result.limit = 'matches'
    } else {
      const named = Object.entries(match.groups ?? {})
      slots -= match.length - 1 + named.length
      for (let i = 1; i < match.length; i++) remaining -= match[i]?.length ?? 0
      for (const [name, value] of named) remaining -= name.length + (value?.length ?? 0)
      if (slots < 0 || remaining < 0) result.limit = 'captures'
      else result.matches.push({
        start: match.index, end: match.index + match[0].length,
        captures: match.slice(1), named,
      })
    }
    // Only complete replacement previews may be returned. Match mode can stop at the first omitted row.
    if (result.limit && !preview) break
  }
  if (preview) {
    result.output = preview.finish()
    if (result.output === undefined) return overflow
  }
  return result
}
