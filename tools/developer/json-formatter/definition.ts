import { Braces } from 'lucide-react'
import type { ToolDefinition } from '../../../core/registry/types'

export const jsonFormatter = {
  id: 'json-formatter',
  name: 'JSON Formatter',
  description: 'Format, minify, and validate JSON.',
  category: 'developer',
  icon: Braces,
  keywords: ['json', 'format', 'formatter', 'beautify', 'pretty print', 'minify', 'validate'],
  interfaces: ['dashboard'],
  loadComponent: () => import('./JsonFormatter'),
} satisfies ToolDefinition
