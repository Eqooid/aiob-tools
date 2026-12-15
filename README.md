# Aiob Tools

All-in-One Browser Tools is a local-first extension for Google Chrome and Microsoft Edge.

Version 0.1.0 is in development. The toolbar popup opens an independent dashboard in a new tab. Both pages follow the system color scheme. No utilities are available yet.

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
| `pnpm test` | Runs Vitest once for dashboard navigation and error propagation |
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

- `entrypoints/popup/` contains the React toolbar UI, navigation helper and tests.
- `entrypoints/dashboard/` builds the independent `dashboard.html` page.
- `components/` contains the shared identity and a customized shadcn/ui Button. `components.json` configures aliases and `lib/utils.ts` merges classes.
- `assets/styles/globals.css` defines shared Tailwind CSS v4 tokens and system themes.
- `public/icon/` contains local PNG icons.
- `wxt.config.ts` configures WXT, React, Vite, Tailwind and Manifest V3. Both pages use Lucide React icons.

## Privacy and limitations

The production extension requests no browser or host permissions. It opens its own packaged dashboard with the tabs API. It has no content scripts, background worker, analytics, external requests or persistent storage.

WXT adds a worker, localhost access, development CSP settings, and tabs and scripting permissions for local reloading in development. Use the production directory for permission checks.

Only Chrome and Edge are targeted. Each activation opens a new dashboard tab. There is no manual theme selector.
