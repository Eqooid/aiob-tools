import { ScanSearch } from 'lucide-react'
import type { ToolDefinition } from '../../../core/registry/types'

export const pageInspector = {
  id: 'page-inspector',
  name: 'Page Inspector',
  description: 'Inspect page structure, document metadata, Open Graph and Twitter Cards.',
  category: 'inspector',
  icon: ScanSearch,
  keywords: ['metadata', 'open graph', 'twitter card', 'website', 'headings', 'links', 'images', 'forms', 'iframes'],
  interfaces: ['sidepanel'],
  loadComponent: () => import('./PageInspector'),
} satisfies ToolDefinition
