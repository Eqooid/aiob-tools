type Failure = { ok: false; error: string }
type Result = { ok: true; output: string } | Failure

export function validateJson(input: string): { ok: true } | Failure {
  if (!input.trim()) return { ok: false, error: 'Enter JSON to continue.' }

  try {
    JSON.parse(input)
    return { ok: true }
  } catch (error) {
    // Never echo parser excerpts, which can contain private input.
    const location = error instanceof SyntaxError
      ? /\bline (\d+) column (\d+)\)?$/i.exec(error.message)
      : null
    return {
      ok: false,
      error: location
        ? 'Invalid JSON at line ' + location[1] + ', column ' + location[2] + '.'
        : 'Invalid JSON. Check quotes, commas, and brackets.',
    }
  }
}

// Copy entire tokens from the validated source, including original number and string spellings.
function render(input: string, pretty: boolean): Result {
  const validation = validateJson(input)
  if (!validation.ok) return validation

  const parts: string[] = []
  let depth = 0
  let previous = ''
  let indentationSize = 0

  for (let i = 0; i < input.length;) {
    const start = i
    const char = input[i++]!
    if (/\s/.test(char)) continue

    if (char === '"') {
      while (i < input.length) {
        const next = input[i++]
        if (next === '\\') i++
        else if (next === '"') break
      }
    } else if (!'{}[],:'.includes(char)) {
      while (i < input.length && !/[\s,\]}]/.test(input[i]!)) i++
    }

    if (pretty) {
      const closing = char === '}' || char === ']'
      const opened = previous === '{' || previous === '['
      if (closing) depth--
      const emptyContainer = opened && closing
      if (!emptyContainer && (previous === ',' || opened || closing)) {
        // Bound whitespace amplification for adversarial nesting.
        indentationSize += depth * 2
        if (indentationSize > 16 * 1024 * 1024) {
          return { ok: false, error: 'Too much indentation. Format a smaller section or minify instead.' }
        }
        parts.push('\n', '  '.repeat(depth))
      } else if (previous === ':') {
        parts.push(' ')
      }
      if (char === '{' || char === '[') depth++
    }

    parts.push(input.slice(start, i))
    previous = char
  }

  return { ok: true, output: parts.join('') }
}

export function formatJson(input: string) {
  return render(input, true)
}

export function minifyJson(input: string) {
  return render(input, false)
}
