export const limits = {
  pattern: 10_000, text: 200_000, replacement: 10_000, matches: 1_000, highlights: 1_000,
  captures: 5_000, captureText: 500_000, output: 1_000_000, timeout: 2_000, debounce: 250,
}

export const flags = [
  ['g', 'Global', 'Find all matches'],
  ['i', 'Ignore case', 'Match without regard to case'],
  ['m', 'Multiline', 'Let ^ and $ match line boundaries'],
  ['s', 'Dot all', 'Let . match line breaks'],
  ['u', 'Unicode', 'Treat surrogate pairs as single code points'],
  ['y', 'Sticky', 'Match only at the current position'],
] as const

export type Draft = { pattern: string; flags: string; text: string; replacement: string; mode: 'Match' | 'Replace' }
export type RegexWorkspace = Draft & { timedOut?: boolean }
export const initial: RegexWorkspace = { pattern: '', flags: 'g', text: '', replacement: '', mode: 'Match' }

export function toggle(selected: string, flag: string) {
  return flags.map(([key]) => key).filter(key => selected.includes(key) !== (key === flag)).join('')
}

export type Match = {
  start: number
  end: number
  captures: (string | undefined)[]
  named: [string, string | undefined][]
}

export type Result = {
  matches: Match[]
  limit?: 'matches' | 'captures'
  output?: string
}
export type Failure = { error: string; field?: 'pattern' | 'text' | 'replacement'; timedOut?: boolean }
export type Outcome = Result | Failure
export type Response = { outcome: Outcome; duration: number }

export function validate(draft: Draft): Failure | undefined {
  for (const field of ['pattern', 'text', 'replacement'] as const) {
    if (field === 'replacement' && draft.mode === 'Match') continue
    if (draft[field].length > limits[field]) {
      const label = { pattern: 'Pattern', text: 'Test string', replacement: 'Replacement' }[field]
      return { field, error: label + ' exceeds ' + limits[field].toLocaleString('en') + ' UTF-16 code units.' }
    }
  }
  if (draft.flags.length > flags.length || new Set(draft.flags).size !== draft.flags.length ||
    [...draft.flags].some(key => !flags.some(([flag]) => flag === key))) {
    return { field: 'pattern', error: 'Invalid expression flags.' }
  }
}

export function summary({ matches, limit }: Result) {
  const count = matches.length.toLocaleString('en')
  if (limit === 'captures') return 'Capture limit reached. Showing ' + count + ' complete matches.'
  if (limit) return 'Showing the first ' + count + ' matches.'
  return matches.length ? count + (matches.length === 1 ? ' match' : ' matches') : 'No matches'
}

export function values(text: string, matches: Match[]) {
  return matches.map(m => text.slice(m.start, m.end)).join('\n')
}

export const unavailable = 'Worker unavailable. Reload the dashboard and try again.'
export const timeout = 'Execution timed out. Simplify the pattern or reduce the input.'
