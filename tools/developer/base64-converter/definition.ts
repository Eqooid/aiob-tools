import { Binary } from 'lucide-react'
import type { ToolDefinition } from '../../../core/registry/types'

export const base64Converter = {
  id: 'base64-converter',
  name: 'Base64 Encoder/Decoder',
  description: 'Encode and decode Base64 and Base64URL text.',
  category: 'developer',
  icon: Binary,
  keywords: ['base64', 'base64url', 'encode', 'decode', 'encoding', 'decoding', 'utf8', 'utf-8', 'text', 'converter'],
  interfaces: ['dashboard'],
  loadComponent: () => import('./Base64Converter'),
} satisfies ToolDefinition
