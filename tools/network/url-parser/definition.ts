import { Link2 } from 'lucide-react'
import type { ToolDefinition } from '@/core/registry/types'

export const urlParser = {
  id: 'url-parser',
  name: 'URL Parser & Query Editor',
  category: 'network',
  description: 'Inspect URLs, edit query parameters, and encode or decode URI values.',
  icon: Link2,
  keywords: ['url', 'uri', 'url parser', 'query', 'query string', 'query parameters', 'query editor',
    'url builder', 'url encode', 'url decode', 'percent encoding', 'redirect uri', 'url components'],
  interfaces: ['dashboard'],
  loadComponent: () => import('./UrlParser'),
} satisfies ToolDefinition
