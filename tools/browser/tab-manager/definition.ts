import { PanelsTopLeft } from 'lucide-react'
import type { ToolDefinition } from '../../../core/registry/types'

export const tabManager = {
  id: 'tab-manager',
  name: 'Tab Manager',
  category: 'browser',
  description: 'Search and manage open tabs across browser windows.',
  icon: PanelsTopLeft,
  keywords: ['tabs', 'browser', 'windows', 'open tabs', 'switch', 'pin', 'mute', 'close', 'manage tabs',
    'duplicate', 'duplicates', 'duplicate tabs', 'find duplicates', 'duplicate detector', 'cleanup tabs'],
  interfaces: ['dashboard'],
  loadComponent: () => import('./TabManager'),
} satisfies ToolDefinition
