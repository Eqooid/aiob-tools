import { expect, it } from 'vitest'
import { updateWorkspace, type ToolWorkspaces } from './workspace'
import { decodeJwt } from '../tools/developer/jwt-decoder/jwt'
import { initialWorkspace, swap } from '../tools/developer/base64-converter/base64'
import { initialWorkspace as uuidDefaults } from '../tools/developer/uuid-generator/uuid'
import { edit, initial, parse } from '../tools/network/url-parser/url-parser'
import { initial as timestampDefaults } from '../tools/developer/timestamp-converter/timestamp'
import { initial as regexDefaults } from '../tools/developer/regex-tester/regex'

it('preserves the regex draft across tool navigation without worker state', () => {
  const state: Partial<ToolWorkspaces> = {}
  const draft = { mode: 'Replace', pattern: '(abc)', flags: 'giu', replacement: '$1!', text: 'abc' } as const
  const saved = updateWorkspace(state, 'regex-tester', regexDefaults, draft)
  const away = updateWorkspace(saved, 'url-parser', initial, initial)
  expect(away['regex-tester']).toEqual(draft)
  expect(state).toEqual({})
})

it('preserves timestamp precision, mode, calendar and zones while another tool changes', () => {
  const state: Partial<ToolWorkspaces> = {}
  const draft = { ...timestampDefaults, mode: 'Date & Time', format: 'Unix nanoseconds',
    input: '1735689600123456789', calendar: { ...timestampDefaults.calendar, date: '2025-01-01' },
    zones: ['Europe/London'] } as const
  const saved = updateWorkspace(state, 'timestamp-converter', timestampDefaults, { ...draft, zones: [...draft.zones] })
  const away = updateWorkspace(saved, 'url-parser', initial, initial)
  expect(away['timestamp-converter']).toEqual(draft)
  expect(state).toEqual({})
})

it('preserves independent URL drafts across tool navigation and resets only the current view', () => {
  const input = 'https://example.test/?tag=a&tag=b'
  const draft = edit(parse(input).source!.rows, 1, 'value', 'new')
  const workspaces: Partial<ToolWorkspaces> = {}
  const editor = updateWorkspace(workspaces, 'url-parser', initial, { ...initial, input, draft })
  const codec = updateWorkspace(editor, 'url-parser', initial, current => ({
    ...current, view: 'Encode / Decode', codec: { mode: 'Full URI', input: 'hello world' },
  } as const))
  const away = updateWorkspace(codec, 'json-formatter', empty, { ...empty, input: '{}' })
  expect(away['url-parser']).toMatchObject({ input, draft, view: 'Encode / Decode' })
  const reset = updateWorkspace(away, 'url-parser', initial, current => ({ ...current, draft: undefined }))
  expect(reset['url-parser']).toMatchObject({ input, codec: { input: 'hello world' } })
  expect(reset['json-formatter']).toEqual({ input: '{}', output: '' })
  expect(workspaces).toEqual({})
})

it('keeps the UUID batch version independent from settings and clears only the batch', () => {
  const id = 'uuid-generator'
  expect(uuidDefaults).toEqual({
    version: 'v4', quantity: '1', uppercase: false, hyphens: true, braces: false, outputFormat: 'plain',
  })
  const drafts: Partial<ToolWorkspaces> = { 'jwt-decoder': { input: 'draft' } }
  const batch = { version: 'v4', values: ['919108f7-52d1-4320-9bac-f847db4148a8'] } as const
  const generated = updateWorkspace(drafts, id, uuidDefaults, { ...uuidDefaults, batch })
  const settings = {
    version: 'v7', quantity: '10', uppercase: true, hyphens: false, braces: true, outputFormat: 'sql',
  } as const
  const edited = updateWorkspace(generated, id, uuidDefaults, current => ({ ...current, ...settings }))
  expect(edited[id]).toEqual({ ...settings, batch })
  const cleared = updateWorkspace(edited, id, uuidDefaults, current => ({ ...current, batch: undefined }))
  expect(cleared[id]).toEqual(settings)
  expect(cleared['jwt-decoder']).toBe(drafts['jwt-decoder'])
  expect(drafts[id]).toBeUndefined()
})

const empty = { input: '', output: '' }

it('preserves Base64 settings and isolates swaps and resets from JSON and JWT', () => {
  const drafts: Partial<ToolWorkspaces> = {
    'json-formatter': { input: '{}', output: '{}' },
    'jwt-decoder': { input: 'draft' },
  }
  const id = 'base64-converter'
  expect(initialWorkspace).toEqual({ input: '', variant: 'base64', padding: true })
  const edited = updateWorkspace(drafts, id, initialWorkspace, {
    input: 'f', variant: 'base64url', padding: false, result: { output: 'Zg', kind: 'encoded' },
  })
  const swapped = updateWorkspace(edited, id, initialWorkspace, swap)
  expect(swapped[id]).toMatchObject({
    input: 'Zg', variant: 'base64url', padding: false, result: { output: 'f', kind: 'swapped' },
  })
  const cleared = updateWorkspace(swapped, id, initialWorkspace, ({ variant, padding }) => ({
    input: '', variant, padding,
  }))
  expect(cleared[id]).toEqual({ input: '', variant: 'base64url', padding: false })
  expect(cleared['json-formatter']).toBe(drafts['json-formatter'])
  expect(cleared['jwt-decoder']).toBe(drafts['jwt-decoder'])
})

it('isolates JWT edits and resets from the JSON workspace in both directions', () => {
  const input = 'eyJhbGciOiJub25lIn0.e30.'
  const result = decodeJwt(input, 0)
  if (!result.ok) throw new Error('Invalid test fixture')
  const jwt = { input, decoded: result.decoded }
  const json = { input: 'true', output: 'true' }
  const drafts: Partial<ToolWorkspaces> = { 'jwt-decoder': jwt, 'json-formatter': json }
  const edited = updateWorkspace(drafts, 'jwt-decoder', { input: '' }, { input: 'draft' })
  expect(edited['jwt-decoder']?.decoded).toBeUndefined()
  expect(edited['json-formatter']).toBe(json)
  const cleared = updateWorkspace(drafts, 'jwt-decoder', { input: '' }, { input: '' })
  expect(cleared['json-formatter']).toBe(json)
  expect(updateWorkspace(drafts, 'json-formatter', empty, empty)['jwt-decoder']).toBe(jwt)
})
type Editor = typeof empty
type Drafts = Partial<Record<'first' | 'second', Editor>>

it('starts a new workspace with empty editors only when updated', () => {
  const before: Drafts = {}
  const after = updateWorkspace(before, 'first', empty, current => {
    expect(current).toEqual({ input: '', output: '' })
    return { ...current, input: '1' }
  })
  expect(before.first).toBeUndefined()
  expect(after.first).toEqual({ input: '1', output: '' })
  expect(after.second).toBeUndefined()
})

it.each(['  {\n\t"hello": "สวัสดี 🌍"\n}  ', '{"x":"\\u0061"}', '9007199254740993', '{"partial": '])(
  'keeps draft %j exact across successive updates',
  input => {
    const before: Drafts = {}
    const edited = updateWorkspace(before, 'first', empty, { input, output: '' })
    const processed = updateWorkspace(edited, 'first', empty, current => ({
      ...current, output: current.input,
    }))
    expect(processed.first).toEqual({ input, output: input })
    expect(edited.first).toEqual({ input, output: '' })
  },
)

it('applies rapid functional edits to the latest draft and invalidates old output', () => {
  let drafts: Drafts = { first: { input: '1', output: '1' } }
  for (const digit of '234') {
    drafts = updateWorkspace(drafts, 'first', empty, current => ({
      input: current.input + digit, output: '',
    }))
  }
  expect(drafts.first).toEqual({ input: '1234', output: '' })
})

it('isolates tool IDs and resets only the selected workspace', () => {
  const other = { input: '[1]', output: '[\n  1\n]' }
  const drafts: Drafts = { second: other }
  const updated = updateWorkspace(drafts, 'first', empty, { input: 'true', output: 'true' })
  expect(updated.second).toBe(other)
  const cleared = updateWorkspace(updated, 'first', empty, empty)
  expect(cleared.first).toEqual(empty)
  expect(cleared.second).toBe(other)
  expect(updateWorkspace(cleared, 'first', empty, empty)).toEqual(cleared)
})

it('keeps separate owners independent even for the same ID', () => {
  const firstOwner: Drafts = {}
  const secondOwner: Drafts = {}
  const a = updateWorkspace(firstOwner, 'first', empty, { input: 'a', output: '' })
  const b = updateWorkspace(secondOwner, 'first', empty, current => ({ ...current, input: current.input + 'b' }))
  expect(a.first?.input).toBe('a')
  expect(b.first?.input).toBe('b')
})
