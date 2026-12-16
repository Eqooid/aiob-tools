import { KeyRound } from 'lucide-react'
import type { ToolDefinition } from '../../../core/registry/types'

export const jwtDecoder = {
  id: 'jwt-decoder',
  name: 'JWT Decoder',
  description: 'Decode JWT headers and payloads.',
  category: 'developer',
  icon: KeyRound,
  keywords: ['jwt', 'json web token', 'token', 'decode', 'bearer', 'claims', 'oauth', 'oidc', 'expiration'],
  interfaces: ['dashboard'],
  loadComponent: () => import('./JwtDecoder'),
} satisfies ToolDefinition
