import { Clock3 } from 'lucide-react'
import type { ToolDefinition } from '@/core/registry/types'

export const timestampConverter = {
  id: 'timestamp-converter',
  name: 'Timestamp Converter',
  category: 'developer',
  description: 'Convert Unix timestamps, ISO dates, .NET ticks, and time zones.',
  icon: Clock3,
  keywords: ['timestamp', 'unix', 'epoch', 'datetime', 'date', 'time', 'timezone', 'time zone', 'utc', 'gmt',
    'iso', 'iso 8601', 'seconds', 'milliseconds', 'microseconds', 'nanoseconds', 'ticks', 'dotnet', '.net',
    'time converter', 'date converter'],
  interfaces: ['dashboard'],
  loadComponent: () => import('./TimestampConverter'),
} satisfies ToolDefinition
