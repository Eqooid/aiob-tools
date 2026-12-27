import type { LucideIcon } from 'lucide-react'
import type { ComponentType } from 'react'

export type ToolCategory =
  | 'developer'
  | 'browser'
  | 'inspector'
  | 'network'
  | 'content'
  | 'media'
  | 'productivity'
  | 'ai'

export type ToolInterface = 'popup' | 'dashboard' | 'sidepanel'

export interface ToolQuickAction {
  readonly label: string
  readonly icon: LucideIcon
  readonly execute: () => Promise<{ message: string; error: boolean }>
}

export interface ToolDefinition {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly category: ToolCategory
  readonly icon: LucideIcon
  readonly keywords: readonly string[]
  readonly interfaces: readonly ToolInterface[]
  /** Include a panel-only tool in popup search, dashboard discovery and favorites. */
  readonly panelShortcut?: boolean
  readonly loadComponent: () => Promise<{ default: ComponentType }>
  readonly quickAction?: ToolQuickAction
}
