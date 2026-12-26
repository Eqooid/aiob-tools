import { Regex } from 'lucide-react'
import type { ToolDefinition } from '@/core/registry/types'

export const regexTester = {
  id: 'regex-tester',
  name: 'Regex Tester',
  category: 'developer',
  description: 'Test JavaScript patterns, inspect capture groups and preview replacements.',
  icon: Regex,
  keywords: ['regex', 'regexp', 'regular expression', 'pattern', 'match', 'capture', 'capture group',
    'replace', 'substitution', 'javascript', 'validation'],
  interfaces: ['dashboard'],
  loadComponent: () => import('./RegexTester'),
} satisfies ToolDefinition
