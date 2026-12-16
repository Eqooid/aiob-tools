# Aiob Tools

All-in-One Browser Tools is a local-first extension for Google Chrome and Microsoft Edge.

Version 0.1.0 is in development. The toolbar popup opens an independent dashboard in a new tab. Both pages follow the system color scheme. JSON Formatter is the first available tool.

## JSON Formatter

Choose **JSON Formatter** in the popup to open `dashboard.html#tool/json-formatter` directly. **Open Dashboard** opens the catalog at `dashboard.html`. Use **All tools** or browser history to navigate. Refreshing a tool URL reopens that tool with an empty workspace.

Paste strict JSON into Input. **Format** adds two-space indentation, **Minify** removes insignificant whitespace and **Validate** checks syntax without replacing existing output. All three accept top-level primitives. The formatter uses native parsing for validation and rewrites whitespace in the original text, preserving numeric precision, escape sequences, member order and duplicate keys.

**Copy Output** writes to the system clipboard only on request. If the browser denies access, select and copy the output manually. Edits invalidate previous output.

Each dashboard tab keeps its own input and output in memory. Returning through **All tools**, Back or Forward restores the exact text, including unfinished drafts. **Clear** asks before discarding input. Confirming resets only this tool. Reloading or closing the tab discards its workspaces. These drafts are temporary and are never written to persistent preferences or shared with the popup. This does not guarantee secure memory erasure or clear the system clipboard.

Large documents can briefly block editing. Formatting stops if indentation alone would exceed 16 Mi characters. Error locations depend on the browser. Comments, trailing commas and JSON5 are unsupported.

## Setup

Use Node.js 24 LTS and pnpm 10.34.10. The project also accepts Node 22.12+ within the 22.x line or Node 26+. With Corepack installed, you can substitute `corepack pnpm` for `pnpm` in each command to use the pinned version.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Installation generates WXT types in `.wxt/`. Keep the development server running. If WXT asks you to load the extension manually, follow the steps below with `.output/chrome-mv3-dev/`. Stop the server with Ctrl+C.

## Checks and packaging

| Command | Result |
| --- | --- |
| `pnpm typecheck` | Regenerates WXT types and runs strict TypeScript checks |
| `pnpm test` | Runs Vitest once for JSON processing, workspaces, dashboard navigation and tool discovery |
| `pnpm build` | Builds the unpacked Manifest V3 extension in `.output/chrome-mv3/` |
| `pnpm zip` | Builds and packages `.output/aiob-tools-0.1.0-chrome.zip` |

## Load the production build

1. Run `pnpm build`.
2. In Chrome, open `chrome://extensions`. In Edge, open `edge://extensions`.
3. Turn on **Developer mode** and choose **Load unpacked**.
4. Select the `.output/chrome-mv3/` directory containing `manifest.json`. Both browsers use the same build.
5. Pin Aiob Tools in the extensions menu and open the toolbar popup. Tab to **Open Dashboard** and press Enter. Confirm the dashboard opens in a new tab, survives a refresh and follows changes to the system color scheme.

After rebuilding, use **Reload** on the extension management page and reopen the popup.

## Project layout

- `tools/developer/json-formatter/` contains the tool definition, React editor, processing functions and tests.
- `core/dashboard.ts` maps dashboard tool IDs to URL fragments and resolves them through the registry.
- `core/registry/` contains tool metadata types, the registration list, discovery functions and tests.
- `entrypoints/popup/` contains the React toolbar UI, navigation helper and tests.
- `entrypoints/dashboard/` builds the independent `dashboard.html` page.
- `components/` contains the shared identity and a customized shadcn/ui Button. `components.json` configures aliases and `lib/utils.ts` merges classes.
- `assets/styles/globals.css` defines shared Tailwind CSS v4 tokens and system themes.
- `public/icon/` contains local PNG icons.
- `wxt.config.ts` configures WXT, React, Vite, Tailwind and Manifest V3. Both pages use Lucide React icons.

## Tool registry

The production `toolRegistry` in `core/registry/registry.ts` reads an explicit list of tools defined in source code. Each `ToolDefinition` in `types.ts` has a stable kebab-case ID, display name, description, category, Lucide icon reference, keywords, supported execution interfaces and a typed `loadComponent` function. All fields are readonly.

- Categories include `developer`, `browser`, `inspector`, `network`, `content`, `media`, `productivity` and `ai`.
- Interfaces include `popup`, `dashboard` and `sidepanel`. The last is a metadata value only.

Use `getAllTools()`, `getToolsByCategory(category)` or `getToolsByInterface(target)` on `toolRegistry` to list tools in registration order. `getToolById(id)` matches an exact, case-sensitive ID and returns `undefined` when absent.

`searchTools(query)` trims the query and matches case-insensitive substrings in names and keywords. Blank queries return all tools. Each match appears once in registration order.

### Adding a tool

Follow [JSON Formatter's definition](tools/developer/json-formatter/definition.ts). Export metadata with `satisfies ToolDefinition` and a literal loader such as `loadComponent: () => import('./JsonFormatter')`. The component module must export its React component as default. Import the definition into `registry.ts` and add it to `registeredTools`. Duplicate IDs fail at registry creation.

The popup lists dashboard tools as launch targets. Only the dashboard renders them, using React lazy loading and Suspense. Hash values select registered IDs and never supply import paths.

To retain a draft across navigation, add the tool's stable ID and state shape to `ToolWorkspaces` in `core/workspace.tsx`. Call `useToolWorkspace(id, initialState)` in the tool component and update the returned state like React state. Keep transient feedback and pending operations local. Tools without drafts can skip the hook.

## Privacy and limitations

The production extension requests no browser or host permissions. It opens its own packaged dashboard with the tabs API. It has no content scripts, background worker, analytics, external requests or persistent storage.

WXT adds a worker, localhost access, development CSP settings, and tabs and scripting permissions for local reloading in development. Use the production directory for permission checks.

Only Chrome and Edge are targeted. Each activation opens a new dashboard tab. There is no manual theme selector.
