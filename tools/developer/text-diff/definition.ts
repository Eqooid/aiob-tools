import { FileDiff } from 'lucide-react'
import type { ToolDefinition } from '../../../core/registry/types'

export const textDiff = {
  id: 'text-diff',
  name: 'Text Diff',
  description: 'Compare two texts and review line-by-line changes.',
  category: 'developer',
  icon: FileDiff,
  keywords: ['diff', 'compare', 'comparison', 'text', 'difference', 'changes', 'original', 'modified', 'code', 'configuration'],
  interfaces: ['dashboard'],
  loadComponent: () => import('./TextDiff'),
} satisfies ToolDefinition
