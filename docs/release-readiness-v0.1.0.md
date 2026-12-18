# Aiob Tools v0.1.0 release readiness

**GO for personal use on the tested browsers.** The T10 audit and T10a remediation are complete. No Critical or Major defects were found. T10-02 is resolved. T10-01 is accepted as a minor limitation. System colors may briefly appear before a saved preference loads.

## T11 release preparation

The project owner reported that the final manual smoke test passed after T10a. The browser observations and measurements below are historical T10 and T10a evidence. The T11 clean build and automated checks are recorded separately from the owner's manual review.

The T11 candidate was based on `3a45f0766061d986487c99dfd5ebc4d0e7fd8bd8` with release documentation changes only. See the [GitHub Release notes](releases/v0.1.0.md). T11 covered preparation only. Verify the final ZIP using `SHA256SUMS.txt` from the [v0.1.0 release](https://github.com/Eqooid/aiob-tools/releases/tag/v0.1.0). Earlier checksums below apply only to their respective builds.

## Candidate and verification

- Audited clean `main` at `13801df50ccf2712bdbb1eb595febc38662d0055` on Windows NT 10.0.26300, Node 24.22.3 and pnpm 10.34.10 via Corepack.
- WXT 0.21.5, React and React DOM 19.3.1, TypeScript 6.0.3, Tailwind CSS 4.3.5, Lucide React 1.92.0, Vite 8.4.4 and Vitest 5.1.2.
- Current evidence includes source and artifact inspection, Vitest and Playwright against unpacked production builds in isolated headless browser profiles. Earlier manual reports were excluded from the pass counts. Only synthetic inputs were used.

| Check | Status | Evidence |
| --- | --- | --- |
| Clean install | PASS | Exported HEAD into a temporary directory. After a dropped download, retrying `pnpm install --frozen-lockfile` installed 161 packages and generated WXT types. Lockfile content matches after CRLF normalization. |
| Type checking and tests | PASS | `pnpm typecheck` and `pnpm test` passed in the clean copy and workspace. 396 tests in 13 files, no failures or skips. Extra unused local and parameter checks passed. |
| Lint and formatting | NOT APPLICABLE | No scripts configured. |
| Build and packaging | PASS | `pnpm build` and `pnpm zip` succeeded in both locations. Clean export measured 347.10 kB and 117.64 kB. Only line endings in the two generated HTML files differed between unpacked builds. |
| Dependency advisories | PASS | Both `pnpm audit --prod` and `pnpm audit` returned no known vulnerabilities from npm. No advisory-specific remediation. This is a registry snapshot, not a guarantee. |

The temporary install created a pnpm store junction that made a workspace run discover the suite twice. Moving that audit-only link outside the project restored the same 396 tests as the clean export.

### Verified workspace artifact (original T10 build)

- `.output/chrome-mv3/` contains 20 files totaling 347,074 bytes. Each ZIP entry matched its unpacked file by hash. Sizes agree with the previous rounded baseline.
- `.output/aiob-tools-0.1.0-chrome.zip` is 117,624 bytes. SHA-256 for this exact archive is `566b6bbe211d659d819e85c3fb251c3b228a0e02166ef5f5dd374b388b4cc458`.
- Root manifest, popup and dashboard HTML, local script and CSS references, lazy chunks and 16/32/48/128 PNGs were checked. No source maps, environment files, tests, repository metadata, development URLs or dependency directories were included. No obvious credentials were found in the packaged files.

## Functional evidence

| Native extension checks | Chrome 159.0.8154.107 | Edge 159.0.4402.55 |
| --- | --- | --- |
| Install, actual toolbar popup, initial focus, Escape clearing and browser dismissal | PASS | PASS |
| Popup launch by Enter, dashboard launch, filters, favorites, quick copy and theme menu | PASS | PASS |
| Direct routes, unknown hash, Back/Forward, palette selection, Ctrl+K and Meta+K events, editor focus and selection | PASS | PASS |
| All four tools, per-tab state, navigation, reload reset and copy actions | PASS | PASS |
| Favorite ordering, concurrent changes, cross-tab updates and browser restart persistence | PASS | PASS |
| Theme synchronization, system changes, overrides and restart persistence | PASS | PASS |
| First rendered header always matches saved appearance | PASS | PARTIAL |
| 150% browser zoom at 1280 × 720 across four tools | PASS | PASS |

The native toolbar was opened with the browser action API. Additional keyboard and pointer runs loaded packaged `popup.html` directly at 360 px. Both used real extension storage. The OS appearance signal was emulated. Restart tests reopened the same temporary profile and loaded the same extension path.

- **JSON** — Format, Minify and Validate preserved original tokens, including duplicate names, escaped text, Unicode, primitives and large integers. Tests covered invalid syntax, empty input, deep nesting and prototype-like keys. Browsers retained partial drafts and output across navigation and reset on confirmed Clear or reload. T03a passed, including cancelled Clear and separate tabs.
- **JWT** — Synthetic compact tokens showed decoded header, payload, signature text, expired and invalid time claims and the explicit untrusted-signature warning. Tests covered malformed segments, UTF-8, duplicate names and unsupported forms. Time comparisons use JS numbers. Decoding provides no authentication.
- **Base64** — Verified multiline Unicode and emoji round trips, Swap, Base64URL options and copy. Tests cover padding, canonical trailing bits, alphabet errors, empty input and invalid UTF-8. Text only.
- **UUID** — Checked v4 and v7 generation, output retention, row and quick copy, 1,000 rows and rejection of 1,001. Tests cover quantity bounds, formatting and version/variant bits. Source uses Web Crypto randomUUID for v4 and getRandomValues with a 48-bit timestamp for v7. No Math.random fallback. Same-millisecond order is random.
- **Interaction regressions** — T07a search clearing, T08a next/previous/empty favorite focus, external updates without focus theft, and T09a Tab, Shift+Tab, arrows, Home/End, Enter, Space, Escape and outside clicks passed. Checked actual focus, menu attributes and query preservation. Returning from Favorites and changing themes preserved results and options.
- **Fault injection — PASS** in both browsers. Test-only overrides simulated failed preference reads/writes, delayed confirmations, denied clipboard writes, failed tab creation and a blocked lazy chunk. Observed recovery through Retry, subsequent preference changes or tool reload. Invalid IDs and malformed preferences were also exercised with real local storage. No unexpected page errors or external HTTP requests appeared in normal monitored flows.

## Security and privacy

Manifest V3 identifies Aiob Tools 0.1.0 and opens `popup.html`. Only `storage` is requested. No host or optional permissions, content scripts, worker, exposed resources or custom CSP. The popup uses runtime URLs and tab creation. No production development server or remote code dependency was found.

| WXT key | Area | Type and purpose | Sensitive data risk | Retention |
| --- | --- | --- | --- | --- |
| `local:favoriteToolIds` | browser.storage.local | String array of favorite IDs | Low, reveals selected utilities | Until changed, data cleared or extension removed |
| `local:themePreference` | browser.storage.local | System, light or dark string | Low, appearance preference | Same profile across restarts and normal updates until changed or removed |

Source and runtime inspection found no application persistence of editor data, tokens, generated values, clipboard contents or queries. React renders data as text. Validated registry IDs determine navigation and imports are literal. No application HTML injection, dynamic evaluation, sensitive logging, analytics or clipboard reads were found. Copy actions write on demand. Clipboard contents can outlive the tab. Document teardown ends application access to drafts without guaranteeing secure erasure.

The bundled fetch fallback handles local module preloads. Framework namespace and diagnostic URLs are not application requests. npm downloads and advisory queries occurred during verification only. Production dependency review included React DOM and scheduler, React, Lucide, clsx and tailwind-merge. No dependency changes were made.

## Architecture and performance

Static registry validation rejects duplicate IDs. All four developer definitions have distinct IDs, dashboard support, searchable keywords and literal lazy loaders. Both searches preserve registry order. Only UUID supplies a popup action. Pure processing modules, typed workspaces and shared controls keep additions localized. Stateful tools also require a workspace type entry. No blocking coupling, dead imports or listener leaks were identified in review. StrictMode wrappers and subscription cleanup are present. Extended development-mode soak testing was not performed.

One theme controller serves each document. Favorite lists subscribe once per mounted list. Web Locks serialize participating writers across extension pages. Direct storage writers bypass the lock, and two intentional toggles of the same ID can cancel each other. Theme selections use local serialization and storage notifications.

The two largest shared JS chunks are 239,586 and 41,970 bytes, including React DOM, React, WXT helpers and class merging. CSS is 23,327 bytes. No tool view loaded at catalog startup. All four loaded on demand. Inactive editors unmount while their strings remain in memory. Large inputs can block the main thread. JSON indentation is bounded and JWT input is limited to 4,194,304 characters.

One headless run per browser measured wall time from leaving formatted JSON through reopening and reading both editors via Playwright. At 99,961 input bytes Chrome took 516 ms and Edge 438 ms. At 999,993 bytes they took 4,668 and 2,762 ms. These include automation and data transfer, so they do not isolate rendering latency. Both restored exact contents.

## Visual and accessibility review — PARTIAL

Inspected screenshots of the 360 px popup with four, one and zero results, both themes for all four utilities, catalog, empty Favorites, palette and menus. Dashboard checks included 800 × 620, 1280 × 720, 1366 × 768 and 1920 × 1080. At 150% zoom the four tool pages fit the available 853 CSS pixels without horizontal page overflow.

Compact controls, restrained colors, readable monospace editors, clear warning copy and visible focus rings fit the utility workflow. No decorative clutter or blocking clipping was observed. Reviewed labels, pressed/checked states, live status text and native dialog behavior. Muted text on the surface measures about 7.73:1 light and 6.70:1 dark. Primary button text measures 5.17:1 and 6.98:1. Screen-reader speech and physical macOS shortcuts are **NOT VERIFIED**. This is not a formal WCAG assessment.

## Original T10 findings

| ID and severity | Location and reproduction | Actual behavior, impact and expected result | Proposed follow-up | Blocks release |
| --- | --- | --- | --- | --- |
| T10-01 Minor | `hooks/useTheme.ts`, themeReady. Save Light, emulate dark and reload the dashboard. Also delay the preference read 450 ms. | One ordinary Edge reload first mounted a dark header before settling to Light. The delay produced a system-first render on both pages in both browsers with opposing preferences. Users may see a brief mismatch. Ideally the saved colors appear immediately. | Measure visible frames on desktop before considering a different bounded startup strategy. Keep recovery for stalled reads. | No |
| T10-02 Minor | `components/shared/ToolSearch.tsx` search wrapper and `assets/styles/globals.css` border token. Move focus away from an empty search box. | The resting border against its surface measures 1.27:1 light and 1.31:1 dark. Low-vision users may have trouble distinguishing the field extent. The search icon, placeholder and focus ring remain visible. | Consider a dedicated control outline with at least 3:1 contrast against adjacent surfaces. Retain subtle separators elsewhere. | No |

## T10a — T10-02 resolved

The popup and palette search wrappers inherited the same subtle 1 px border as structural dividers. The Base64 variant selector and UUID version, quantity and output format fields had the same issue. These six controls now use `--control-border` through Tailwind's `border-control-border`. The labeled editor panes, read-only results, native checkboxes, buttons and separators retain their existing styling.

The unpacked production builds in headless Chrome 159.0.8154.107 and Edge 159.0.4402.55 on Windows returned identical computed colors. We traced transparent ancestors to the opaque background and calculated WCAG relative luminance ratios from resolved sRGB values. The borders were fully opaque. Every updated boundary passed the [WCAG 2.2 SC 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) 3:1 target before rounding.

| Controls | Theme | Border before → after | Inner / outer background | Before, inner / outer | After, inner / outer |
| --- | --- | --- | --- | --- | --- |
| Both searches | Light | #E4E4E7 → #8B8B94 | #FFFFFF / #FFFFFF | 1.269 / 1.269 | 3.377 / 3.377 |
| Both searches | Dark | #303036 → #6D6D78 | #1B1B1F / #1B1B1F | 1.309 / 1.309 | 3.359 / 3.359 |
| Base64 and UUID fields | Light | #E4E4E7 → #8B8B94 | #FFFFFF / #FAFAFA | 1.269 / 1.216 | 3.377 / 3.235 |
| Base64 and UUID fields | Dark | #303036 → #6D6D78 | #1B1B1F / #121214 | 1.309 / 1.427 | 3.359 / 3.661 |

Hover retained the resting colors. Search focus retained its blue border and ring (5.17:1 light, 6.75:1 dark). Tool fields retained their offset focus outlines. Chrome screenshot comparisons covered the 360 px popup, palette and all four tools at 1280 × 720 and 800 × 620 in both themes. Field dimensions, text colors and editor space stayed unchanged. Both browsers passed 150% dashboard zoom checks without horizontal page overflow.

Type checking, all 396 tests in 13 files, build and ZIP passed. Both browsers passed checks for search, launching, UUID quick copy, palette, workspace retention, favorite removal focus and theme keyboard navigation. This focused review does not establish full accessibility compliance. The startup flash in T10-01 was outside scope.

**Separate T10a build** — 347,690 bytes unpacked and 117,711 bytes zipped. ZIP SHA-256 is `7bf6c0c0b13b132afae7704e4958ba5f67cd4b800323418392c270db058b6a9a`.

## Manual smoke checklist for future verification

1. Load the verified directory in each regular desktop browser. Check toolbar placement, actual first paint with opposing OS colors, and keyboard behavior at your preferred zoom.
2. Use synthetic data in each utility. Paste copied results into a disposable editor and check clipboard denial under your browser policy.
3. With a screen reader, check search counts, menu selection, favorite removal focus, validation errors and palette dismissal. Check Cmd+K on macOS if used.
4. Restart with favorites and a theme override. Check both preferences and confirm a newly opened dashboard has empty drafts.

These checks complement the automated evidence. Owner confirmation covers the overall smoke test. Individual assistive technology and platform checks are not independently confirmed by that report.
