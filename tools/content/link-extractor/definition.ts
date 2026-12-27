import { Link2 } from 'lucide-react'
import type { ToolDefinition } from '@/core/registry/types'

export const linkExtractor = {
  id: 'link-extractor',
  name: 'Link Extractor',
  category: 'content',
  description: 'Extract, filter, copy and export links from the active page in the Side Panel.',
  icon: Link2,
  keywords: ['link', 'links', 'hyperlink', 'href', 'url', 'extract', 'extractor', 'internal', 'external',
    'anchor', 'download', 'website', 'content'],
  interfaces: ['sidepanel'],
  panelShortcut: true,
  loadComponent: () => import('./LinkExtractor'),
} satisfies ToolDefinition
