import { createContext, useContext, useState } from 'react'
import type { Dispatch, ReactNode, SetStateAction } from 'react'
import type { Base64Workspace } from '../tools/developer/base64-converter/base64'
import type { DecodedJwt } from '../tools/developer/jwt-decoder/jwt'
import type { DiffWorkspace } from '../tools/developer/text-diff/text'
import type { UuidWorkspace } from '../tools/developer/uuid-generator/uuid'
import type { UrlWorkspace } from '../tools/network/url-parser/url-parser'
import type { TimestampWorkspace } from '../tools/developer/timestamp-converter/timestamp'
import type { RegexWorkspace } from '../tools/developer/regex-tester/regex'

export type ToolWorkspaces = {
  'json-formatter': { input: string; output: string }
  'jwt-decoder': { input: string; decoded?: DecodedJwt }
  'base64-converter': Base64Workspace
  'uuid-generator': UuidWorkspace
  'text-diff': DiffWorkspace
  'url-parser': UrlWorkspace
  'timestamp-converter': TimestampWorkspace
  'regex-tester': RegexWorkspace
}

type Workspaces = Partial<ToolWorkspaces>
type WorkspaceState = [Workspaces, Dispatch<SetStateAction<Workspaces>>]
const WorkspaceContext = createContext<WorkspaceState | null>(null)

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const state = useState<Workspaces>({})
  return <WorkspaceContext value={state}>{children}</WorkspaceContext>
}

// Apply each change to the latest React snapshot, including earlier queued edits.
export function updateWorkspace<T extends Record<string, object>, K extends keyof T>(
  workspaces: Partial<T>,
  id: K,
  initial: T[K],
  change: SetStateAction<T[K]>,
) {
  const previous = workspaces[id] ?? initial
  const next = typeof change === 'function' ? change(previous) : change
  if (previous === next) return workspaces
  return { ...workspaces, [id]: next }
}

export function useToolWorkspace<K extends keyof ToolWorkspaces>(id: K, initial: ToolWorkspaces[K]) {
  const context = useContext(WorkspaceContext)
  if (!context) throw new Error('Tool workspaces require a dashboard provider.')
  const [workspaces, setWorkspaces] = context

  function setWorkspace(change: SetStateAction<ToolWorkspaces[K]>) {
    setWorkspaces(current => updateWorkspace(current, id, initial, change))
  }

  return [workspaces[id] ?? initial, setWorkspace] as const
}
