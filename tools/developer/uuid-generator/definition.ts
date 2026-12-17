import { Copy, Fingerprint } from 'lucide-react'
import type { ToolDefinition } from '../../../core/registry/types'
import { generateV4 } from './v4'

export const uuidGenerator = {
  id: 'uuid-generator',
  name: 'UUID Generator',
  description: 'Generate UUID v4 and v7 identifiers.',
  category: 'developer',
  icon: Fingerprint,
  keywords: [
    'uuid', 'guid', 'uuid4', 'uuid7', 'uuid v4', 'uuid v7', 'identifier',
    'unique id', 'generate', 'random', 'correlation id',
  ],
  interfaces: ['dashboard'],
  loadComponent: () => import('./UuidGenerator'),
  quickAction: {
    label: 'Generate and copy UUID v4',
    icon: Copy,
    async execute() {
      const value = generateV4()
      if (!value) return { error: true, message: 'Secure UUID generation unavailable.' }
      try {
        await navigator.clipboard.writeText(value)
        return { error: false, message: 'UUID copied.' }
      } catch {
        return { error: true, message: 'Copy failed. Open UUID Generator to copy manually.' }
      }
    },
  },
} satisfies ToolDefinition
