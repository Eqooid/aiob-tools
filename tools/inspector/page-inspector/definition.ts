import { ScanSearch } from 'lucide-react'
import type { ToolDefinition } from '../../../core/registry/types'

export const pageInspector = {
  id: 'page-inspector',
  name: 'Page Inspector',
  description: 'Inspect document, Open Graph and Twitter Card metadata.',
  category: 'inspector',
  icon: ScanSearch,
  keywords: ['metadata', 'open graph', 'twitter card', 'website'],
  interfaces: ['sidepanel'],
  loadComponent: () => import('./PageInspector'),
} satisfies ToolDefinition
