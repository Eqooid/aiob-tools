# Aiob Tools

All-in-One Browser Tools is a local-first extension for Google Chrome and Microsoft Edge.

**Version 0.1.0** is the first stable version of Aiob Tools. Use the popup to launch JSON Formatter, JWT Decoder, Base64 Encoder/Decoder or UUID Generator. The full-page dashboard lets you switch tools without losing drafts in that tab. Processing runs locally without an account or backend.

Built with WXT, Manifest V3, React, strict TypeScript, Tailwind CSS, shadcn/ui and Lucide React. The project uses pnpm and Vitest. See the [changelog](CHANGELOG.md) and [v0.1.0 readiness review](docs/release-readiness-v0.1.0.md).

## Install from a GitHub Release

1. Open [Aiob Tools v0.1.0](https://github.com/Eqooid/aiob-tools/releases/tag/v0.1.0) and download `aiob-tools-0.1.0-chrome.zip` from **Assets** for either browser. GitHub's automatic **Source code** archives require a build.
2. Optionally download `SHA256SUMS.txt` to the same directory and verify the ZIP using the commands below. If the hash differs, stop and download the files again.
3. Extract the ZIP into a permanent local folder. Keep this folder available while the extension is installed.
4. Open `chrome://extensions` or `edge://extensions`, enable **Developer mode** and choose **Load unpacked**.
5. Select the extracted folder containing `manifest.json`. Pin Aiob Tools to the toolbar if desired.

### Verify the download

In Windows PowerShell, compare the hash with the first field of `SHA256SUMS.txt`, ignoring letter case.

```powershell
Get-FileHash .\aiob-tools-0.1.0-chrome.zip -Algorithm SHA256
Get-Content .\SHA256SUMS.txt
```

On Linux, run this from the directory containing both files and check for `OK`.

```sh
sha256sum -c SHA256SUMS.txt
```

### Update an unpacked installation

Copy any drafts you need before reloading. Download and extract the new production ZIP separately, then back up the existing extension folder if needed. Replace its contents with the new build at the same path. In the same browser profile, select **Reload** on the extension management page, reopen the dashboard and check favorites and appearance. Avoid uninstalling during updates because removal can delete local preferences.

## Image Extractor (unreleased)

On an HTTP or HTTPS page, click the toolbar icon and choose **Image Extractor** or find it under **Content Tools** in the Side Panel selector. If access is missing, click the toolbar icon on that tab and refresh page information. **Extract images** and **Refresh images** take a local snapshot on demand. Switching tabs, navigating, reloading, leaving the tool or clearing results discards it.

Each main-document HTML `img` counts once, including linked images and images in `picture`. The browser's nonempty `currentSrc` takes priority. Otherwise the original `src` resolves against the document base and may differ from the eventual image. Unsupported selected sources never fall back to another candidate. Only HTTP and HTTPS URLs without embedded credentials qualify. Frames, shadow trees, CSS backgrounds and inline SVG are excluded. Lazy and broken images can have URLs without known dimensions. The tool neither scrolls nor loads candidates from `srcset`.

When the browser selects an image, Image Extractor checks the original `src` separately against the document base. It keeps safe values as written and distinguishes a missing attribute from an empty one. A malformed, unsupported, credential-bearing or oversized original is omitted without losing the selected image. An explicit `http:` or `https:` reference without `//` must also pass validation on its own because its interpretation can change with the page's scheme. Without a selected image, the original must supply a valid, nonempty primary URL.

The optional `srcset` field preserves a single URL or up to 32 HTTP(S) candidates with explicit, distinct width or density descriptors of the same kind. Relative URLs are checked against the document base. Embedded credentials, unsupported schemes, malformed syntax or ambiguous values such as literal commas in URL tokens cause the entire field to be omitted. Details and the last two CSV columns report the status of `srcset` and the original `src` independently. Credential checks do not redact sensitive query parameters or temporary signatures from otherwise valid URLs.

Details show browser-reported intrinsic dimensions (possibly density-corrected), their reduced ratio and orientation, and the bounding rectangle in CSS pixels including transforms, fractions and zero sizes. Format is estimated from the URL extension. **Missing alt** excludes explicitly empty attributes. Search filenames, URLs, hosts, alt text and titles. Combine filters for hostname, estimated format, minimum intrinsic dimensions and orientation. **Hide duplicates** keeps the first matching occurrence per exact resolved URL, including query order and fragments.

List and Grid share selection. **Select all** includes matches beyond the rendered batch. Filtering drops hidden selections. Copy or export **All** (including duplicates), **Filtered** or **Selected** in document order. TXT and clipboard use one URL per line. UTF-8 CSV includes metadata and protects possible spreadsheet formulas. Review signed URLs and metadata before sharing.

Both views start with metadata only. **Show thumbnails** lets the panel contact image hosts for rows in or near view. Hosts may see your IP address, the requested path and browser-generated information. Search and filters keep this choice for the current snapshot. Turning it off, hiding or closing the panel, leaving the tool, changing page context, clearing results or starting extraction stops requests and releases previews. The choice is never saved.

Previews use only the selected HTTPS URL, without its fragment. Credentials, queries (even a bare `?`), IP literals, single-label names and known local suffixes are blocked. Private DNS or DNS rebinding can still direct a hostname to a private address. Requests use CORS without credentials, referrers, redirects or HTTP caching. Host policies, authentication, browser restrictions or invalid responses can prevent previews. **Open in new tab** separately navigates a background tab and may send credentials, follow redirects or download a file.

Up to four loads run at once. Each response is limited to 5 MiB while streaming and 10 seconds through the end of the body. PNG, JPEG, WebP, GIF and AVIF must pass MIME, signature and browser decoding checks. Decoding may temporarily use much more memory than the file size. Only a static thumbnail up to 112 pixels per side is retained for nearby rows. Duplicate rows share it. Scrolling back can reload released images. Failures are never retried automatically during that activation.

To check in Chrome and Edge, inspect the Side Panel Network tab while extracting a page with repeated images, a CORS-enabled raster, a query URL and a broken image. Verify no preview traffic until opt-in, then check request headers, fallbacks and the four-load limit under throttling. Scroll, filter, copy and export CSV. Confirm the original URLs remain unchanged. Disable previews during loading, then check that refreshing, switching tabs or switching tools also stops loading and resets the checkbox.

Limits are 100,000 DOM nodes, 5,000 inspected images, 2,000 returned occurrences and 2 MiB of serialized data. Partial totals cover captured results only. URLs over 8,192 UTF-16 units are skipped. Alt, title and loading are capped at 500 units each with truncation flagged. A `srcset` over 2,048 units is discarded in full before candidate validation. Results stay in memory and render in batches of 60.

## Link Extractor (unreleased)

On an HTTP or HTTPS page, click the Aiob Tools toolbar icon and choose **Link Extractor**, or use **Open Side Panel → Link Extractor**. Dashboard search and Favorites show how to open it on a webpage. Choose **Extract links** or **Refresh links** for a local snapshot. Changing tabs, navigating, refreshing the page, leaving the tool or clearing results discards the snapshot. If access is missing, invoke the toolbar icon on the intended page and refresh the panel's page information. Browser restrictions still apply.

The tool reads main-document HTML `a[href]` and `area[href]` in order, excluding frames, shadow trees and editable content. Relative references use the document base. HTTP and HTTPS links are internal when the hostname matches exactly, even across schemes or ports. Other subdomains are external. A fragment on the same resolved document, including its query, is an anchor. Email and telephone links can be copied and exported. Only HTTP and HTTPS destinations can be opened in a background tab. Unsupported schemes and embedded credentials are skipped. Download indicates an HTML attribute, with no check of server behavior.

Search text, URLs, original hrefs or hostnames and combine a category or download filter with a hostname. **Hide duplicate URLs** keeps the first matching occurrence of each exact resolved URL after filtering, preserving query order and fragments. **Select all** includes filtered rows beyond the current batch. Hidden selections are removed. Choose **All** (including duplicates), **Filtered** or **Selected** for copying and export in document order. TXT and clipboard use one URL per line. UTF-8 CSV includes metadata and prefixes potential spreadsheet formulas with an apostrophe. URLs may include sensitive parameters. Review them before sharing.

Limits are 10,000 candidate links, 5,000 returned occurrences, 100,000 node visits including label traversal, 128 label nodes per link and 2 MiB of serialized extraction data. Lists load 100 rows at a time. URLs over 8,192 UTF-16 units are skipped. Labels and other metadata are capped at 500 units, with incomplete fields flagged per row in details and CSV. Partial counts describe the captured subset. Results remain in memory.

## Regex Tester (unreleased)

Open **Developer Tools → Regex Tester** and enter a JavaScript (ECMAScript) pattern without slash delimiters. Toggle `g` (on by default), `i`, `m`, `s`, `u` and `y`. **Match** highlights results and lists zero-length matches by position. Expand a row to inspect captures. Positions are zero-based UTF-16 offsets with an exclusive end. **Replace** previews JavaScript string substitutions such as `$1` and `$<name>` without changing the input. Syntax support follows your browser.

Drafts stay in dashboard memory. After 250 ms of inactivity a local worker runs for up to 2 seconds. Edit the draft to retry after a timeout. Limits in UTF-16 code units are 10,000 each for pattern and replacement, 200,000 for input and 1,000,000 for output. Oversized previews are rejected. Results, highlights and match copying cover up to 1,000 complete matches, with a combined budget of 5,000 numbered and named captures and 500,000 code units for capture names and values. Preview generation continues beyond the displayed matches.

## Timestamp Converter (unreleased)

Open **Developer Tools → Timestamp Converter** or search for **epoch** in the popup or dashboard. **Timestamp / ISO** accepts signed Unix seconds with up to nine fractional digits, integer Unix milliseconds, microseconds or nanoseconds, **.NET UTC Ticks** and ISO 8601. Ticks count 100 ns intervals since 0001-01-01 UTC. The converter assumes UTC and cannot infer DateTimeKind.

**Auto detect** is a heuristic. A date prefix selects ISO and decimals select seconds. Ignoring the sign and leading zeros, integers with up to 10 digits default to seconds, 11–13 to milliseconds, 14–16 to microseconds and longer values to nanoseconds. Positive 18-digit values representing ticks in 1970–2099 take precedence over nanoseconds. Check the interpretation and select a format explicitly for ambiguous values such as `1000` or zero. Input is limited to 128 characters to bound integer parsing.

ISO input uses `YYYY-MM-DDTHH:mm:ss`, optional fractional seconds (1–9 digits) and a required `Z` or signed offset from `-14:00` to `+14:00`. Both calendar input and the resulting UTC instant must fall in years 0001–9999. Leap seconds are unsupported. Exact seconds and ISO output preserve nanoseconds. Integer results round down toward negative infinity when smaller units are lost.

**Date & Time** keeps an independent draft with millisecond precision. Choose UTC, browser local time or a signed offset. For a skipped or repeated local time, choose a valid time or supply an explicit offset. **Time zones** compares the same instant using the browser's available timezone rules, including daylight saving time. Dates outside the display range are unavailable.

The current Unix clock uses the local system clock while the tool is visible. **Use current time** captures one millisecond-precision snapshot in the selected format, ISO for Auto detect or UTC for Date & Time. Relative time updates in seconds, minutes, hours or days without changing the snapshot. All conversion is local. Drafts and added zones survive tool changes in memory until the dashboard tab reloads or closes.

## URL Parser & Query Editor (unreleased)

Open **Network Tools → URL Parser & Query Editor** or search for **URL** in the popup or dashboard. Paste an absolute HTTP or HTTPS URL into **Parser & Editor**. The tool never requests or opens it. **Original components** shows the browser's normalized interpretation, which can change host casing, encode Unicode or hide a default port. Embedded credentials stay out of that list but remain in the original and generated URLs. Review sensitive values before copying.

Edit keys and values in order, including individual occurrences of a repeated key. Query fields decode once, with `+` interpreted as a space and `%2B` as a literal plus. Invalid percent escapes or UTF-8 leave the affected field in its raw form with a warning. Editing it treats the replacement as decoded text. A new blank row contributes nothing until you enter a key or value.

Multiline query keys and values keep their own consistent line endings when edited. New fields and edits to fields with mixed line endings use LF. Reverting the text restores the original encoding exactly.

**Generated URL** keeps the original spelling, surrounding whitespace, bare flags, repeated separators and fragment where untouched. Only edited fields use form encoding. Removing the last parameter removes the query delimiter. **Reset changes** restores the original query exactly. Editing signed URLs may invalidate their signatures.

In **Encode / Decode**, use **Component** for a single value or **Full URI** to preserve URI separators. Both modes follow JavaScript URI rules and leave literal plus signs unchanged when decoding. **Swap** exchanges input and output without running another conversion.

Both views work locally and keep independent drafts in this dashboard tab's memory across tool changes. Reloading or closing the dashboard discards them. Copy actions write to the clipboard only when requested.

## Tab Manager (unreleased)

Open **Browser Tools → Tab Manager** in the dashboard, search for **tabs** in the popup or command palette, or use `dashboard.html#tool/tab-manager`. You can favorite the tool before granting access.

In a production build, select **Allow tab access** to request the optional `tabs` permission for titles and URLs. If you decline, the other tools remain available and **Try again** requests access only when selected. The browser remembers the grant. **Revoke tab access** clears the list and search and disables management until you grant access again.

The current dashboard window appears first. Each normal window lists its tabs in browser order. **Focused** identifies the foreground window and **Active** identifies each window's selected tab. Private windows (Incognito or InPrivate), popups and DevTools are excluded. Collapse windows independently. Searching temporarily expands matches, and Escape clears the search.

Search runs locally over titles, hosts, ports and sanitized HTTP(S) addresses including paths. The tool strips credentials, query strings and fragments, uses generic labels for special addresses and displays local icons. Titles and paths can still reveal sensitive information. Tab Manager keeps its list and search only in memory while open. It listens for browser changes and **Refresh** rereads the list without reloading websites.

Select a row to activate its tab and focus the window. The actions menu can pin, unpin, mute, unmute or close one tab. Closing always requires confirmation. Check the title and hostname carefully, especially for pinned tabs. Unsaved work can be lost. The tool protects its own dashboard and checks for another tab in the target window before removal. A navigation, move or replacement can cancel confirmation. Browser checks and removal are separate operations, so a simultaneous external change can still race the final check. Loading tabs and tabs without a reliable identity may be unavailable for closing.

### Duplicate tabs

In Tab Manager, select **Duplicates** to compare tabs across normal windows using the same optional tab access. The count shows extra tabs beyond one per group, including protected tabs. Matching uses the exact committed HTTP or HTTPS address the browser reports, including the query, parameter order and fragment. Full addresses are compared locally in memory. Search uses the same sanitized fields as **All Tabs** and shows the entire matching group.

Private tabs, internal and extension pages, files, addresses with credentials, pending navigations and tabs with incomplete or invalid information are excluded. Discarded tabs can qualify without being reloaded. Pinned, active, audible and last-in-window tabs are protected. Each group also keeps one tab, preferring pinned, then active, then audible, then the dashboard window, then browser order. Use **Keep** to change it.

Select individual tabs or check a group to select its closable tabs. Changing the search or leaving Duplicates clears selection. Review the tab and window counts before confirming **Close selected**. Identical addresses can have different page state, and closing can lose unsaved work. The tool rechecks the remaining selection before each close and stops if safety checks fail. Browser changes can still race a close, and completed closes cannot be rolled back by Tab Manager.

To smoke test in Chrome and Edge, use a clean profile with a production build and disposable tabs across two normal windows. Decline, retry and grant access. Filter by a title and port, clear the search and switch windows. Test pinning, muting and live changes from the browser. Cancel a close, navigate during confirmation and then confirm a separate disposable close. Check the dashboard and last-tab protections. Revoke access and verify the list disappears. Check Page Inspector with and without a toolbar invocation.

## Side Panel (unreleased)

Use a development or local production build for this feature. The published v0.1.0 ZIP contains the popup and dashboard only.

On a regular web page, click the Aiob Tools toolbar icon and choose **Open Side Panel**. A fresh panel defaults to **Page Inspector**, falling back to the first registered panel tool. Open the selector with a click, Enter or Space and search by name, keyword or category. Use ↑ and ↓ to move and Enter to select. Escape dismisses the list. Tab moves on to the workspace.

Searching, dismissing the selector, changing the theme and selecting the current tool preserve the workspace. Switching tools releases the previous workspace and its page data. Your selection lasts for the panel instance. Switching tabs updates page access and clears stale results without changing tools. Inspection and extraction always require a separate click.

The popup's generic **Open Side Panel** keeps an existing panel's selection. A tool shortcut sends a request only after the browser confirms opening, so a failed open leaves the workspace intact. Extension session storage holds only the tool ID, window ID, click timestamp and request ID. Requests expire 10 seconds after the click and are removed when processed.

Manual selection takes priority over earlier requests and ties in the same millisecond. Distinct popup requests can share a timestamp, so their exact click order within that millisecond is unknown. If the popup closes before it can send the request, delivery fails or the browser recreates the panel, choose the tool manually. Opening a tool does not grant additional permissions.

**Page Inspector** follows the active tab in that window. Before inspection, Overview shows browser-provided information including title, hostname, HTTP or HTTPS URL, protocol and loading status. **Copy URL** includes query parameters and fragments.

The `sidePanel` permission opens the browser's panel. Invoking the toolbar action can grant temporary `activeTab` access for that tab and origin. The grant can survive same-origin navigation but ends on a different origin or tab closure. Switching tabs does not grant access. Click the toolbar icon again on the desired tab, dismiss the popup and select **Refresh page information** in the panel. Refresh only reads metadata. It neither reloads the site nor grants permission.

Optional `tabs` access can make titles and full URLs visible in Page Inspector without a toolbar invocation. It does not authorize website inspection. If inspection fails, invoke the toolbar action on the intended page, refresh the panel and try again. Browser settings, extension pages and protected stores may withhold information or block inspection even after invocation. The panel hides unsupported schemes and addresses containing credentials.

### Inspect a page

Select **Inspect Page** to take a read-only snapshot of the rendered main document. The `scripting` permission lets the extension run its bundled reader in an isolated world with the existing tab grant. Opening the panel and refreshing browser information never run the reader.

- **Overview** uses the document title and adds declared language, charset and doctype.
- **Metadata** lists description, keywords, author, canonical URL, robots, Googlebot, viewport, theme color, generator and declared favicon URL.
- **Social Metadata** lists Open Graph title, description, type, URL, site name, locale and images with declared alt text, width and height. Twitter Card fields include card, title, description, image, image alt text, site and creator.

Select **Inspect Again** after a dynamic update. The snapshot stays fixed until you inspect again or the panel detects navigation, reload, a tab change or loss of access. Changes without observable tab events, including same-address document replacements, can leave a snapshot out of date. Closing the panel discards its in-memory data when the browser destroys the panel document.

**Copy JSON** copies the snapshot with two-space indentation, including the heading outline, counts and `structure.limits` flags. Missing metadata declarations are omitted, missing overview text is empty and absent Open Graph images use an empty list. Review URLs, metadata and headings for private information before sharing. Processing stays local. The inspector stores no history, sends no page data and never fetches linked resources.

The reader checks up to 1,024 direct children of the document head. It trims whitespace and keeps the first nonempty supported value per field, plus up to ten Open Graph images in declaration order. Image details belong to the preceding image. Dimensions are positive integer declarations of up to nine digits. URLs resolve against the document base and must use HTTP or HTTPS without credentials. Invalid URLs are omitted. Text is capped at 4,096 UTF-16 units and URLs at 8,192. Oversized metadata URLs are skipped and oversized page addresses prevent inspection. The metadata budget remains 128 KiB. The panel and JSON report truncation and omitted invalid URLs.

### Page structure

The same inspection reads declared HTML in the main document body, including hidden elements. Expanding a section only reveals existing results. The reader skips editable regions, script, style and template content, shadow roots and frame documents. It makes no visibility or layout measurements.

- **Headings** lists H1 through H6 in document order with normalized whitespace. It shows missing or multiple H1s, empty headings and jumps of more than one level deeper. These are observations without a score.
- **Links** counts anchors with `href`. Fragment-only, email, telephone and other declarations are separate from internal and external HTTP(S) links. Relative addresses use the document base. Internal means the same origin as the page, including scheme and port. Unique destinations ignore fragments and retain paths and queries. New-tab and nofollow counts can overlap other categories.
- **Images** distinguishes nonempty, missing and blank alt attributes, counts lazy loading and checks for positive integer width and height declarations.
- **Forms** counts methods and controls, including standalone inputs, textareas and selects. Missing or invalid methods default to GET. The reader skips control text and never reads values, field names, file details or submission targets.
- **Iframes** compares declared HTTP(S) sources with the page origin. Missing, unsupported and inline sources count as other. A frame's actual security origin can differ from its declaration. Only sandbox presence and missing or blank titles are counted alongside sources.

Only heading text and aggregate body statistics leave the page. The scan stops at 50,000 elements, 150,000 nodes, an attribute over 8,192 UTF-16 units or 8 Mi units of processed body attributes. Heading text reads are bounded to 4,096 units per text node and 1 Mi units overall. The outline keeps up to 200 headings of 256 units each. Temporary tracking holds up to 5,000 unique destinations or 1 Mi units of URLs. The reader drops trailing outline entries as needed to fit 256 KiB of formatted UTF-8 JSON.

Incomplete counts show what the reader saw so far. Outline and destination limits allow counting to continue. A missing or fully editable body yields an incomplete scan. The JSON flags distinguish traversal, outline, heading text, empty heading counts and destination limits.

To smoke test in Chrome and Edge, inspect a non-sensitive page, expand all five sections with Enter or Space and paste **Copy JSON** into JSON Formatter. Check that the outline and totals match the panel. Switch tabs, reload and navigate within and across origins. Check that old snapshots disappear and each window follows its own tab. Check Copy URL, Open Dashboard and theme synchronization across all three interfaces.

## Appearance

Use the monitor, sun or moon button in the header. **System** (default) follows the operating system automatically. **Light** and **Dark** override it. Use the arrow keys to move, Enter or Space to choose, and Escape to close the menu without clearing a popup search.

WXT saves only the preference under `local:themePreference` in the same browser profile. Open dashboards and the popup follow changes automatically. Startup uses system colors until storage responds, so a slow read may briefly show them before an override applies.

To check, open two dashboards, format some JSON and change the theme from the popup. Both tabs should update without losing the input or output. Reopen the popup after a browser restart, then choose System and change the OS appearance.

Open the theme menu with Enter and press Shift+Tab. The menu should close with focus on the theme button. Reopen it and press Tab to continue to the next control. Neither action should change the preference.

## Favorite tools

Select the star beside a tool in the popup or **All tools** to add it to your favorites. Select a filled star to remove it. Enter and Space also work on the focused star. Open **Favorites** in the dashboard header (`dashboard.html#favorites`) to browse or remove favorites.

The popup lists favorites first when search is blank, keeping registry order within each group. Typed searches and the dashboard palette keep their usual order. Each dashboard tab retains its own temporary workspaces when you visit Favorites.

To check synchronization, open Favorites in two dashboard tabs and star a tool from the popup. Both tabs should update immediately. Reopen the popup after a browser restart, then remove the last favorite in a dashboard tab and check the empty view in the other.

In Favorites, Tab to a filled star and press Space or Enter. Focus should move to the next star, the previous star at the end of the list, or **Browse all tools** after the last removal.

## Search tools

Start typing as soon as the popup opens, or choose **Search tools** in the dashboard header from any tool. The popup opens dashboard tools in a new tab and both extractors in the Side Panel. The dashboard palette switches tools in the current tab and preserves each workspace across Back and Forward. Dismissing the palette returns focus without changing the route.

Search matches parts of names and keywords in registration order, ignoring case and surrounding spaces. Underlines show name matches. Keyword matches such as `beautify`, `oauth`, `utf8` and `guid` can find tools even when the name has no matching text.

| Key | Action |
| --- | --- |
| Ctrl+K (⌘K on Mac) | Open the dashboard palette, including from an editor |
| ↑ / ↓ in search | Select the previous or next result, wrapping at either end |
| Enter in search | Open the selected tool |
| Escape in the popup with the theme menu closed | Clear any text and return focus to search. With an empty query, leave Escape to the browser. |
| Escape in the palette | Close the palette and discard the query |
| Tab / Shift+Tab | Move between controls, including the active result |
| Enter / Space on the popup UUID copy button | Generate and copy one UUID v4 without opening a tab |

The shortcut works when the dashboard receives the keystroke. Browsers can reserve it for address-bar search. Use the header search button if that happens. The extension registers no system-wide shortcut.

Each search uses only local registry metadata. Queries stay in the current search interface and are never saved, logged, sent over the network or added to URLs. Search cannot inspect tool workspaces or the clipboard.

## Text Diff (unreleased)

In a local build, search for **Text Diff** in the popup or dashboard, or open `dashboard.html#tool/text-diff`. Paste the earlier text into **Original** and the newer text into **Modified**. Either side can be empty. Each editor shows logical lines and Unicode code points. Its **Copy** button writes just that editor's text to the clipboard.

Select **Compare** or press Ctrl+Enter (⌘+Enter on macOS). **Side by Side** scrolls both panes together vertically and independently across long lines. **Unified** shows removals before additions and uses the original text for matching lines. Both views show source line numbers. A minus marks a deletion and a plus marks an addition. Replacements count toward both totals. Each uninterrupted block of edits counts as one change.

By default, comparisons preserve case, spaces, tabs and blank lines. Browsers can normalize line endings in textareas. Comparison treats CRLF, CR and LF alike. A final newline terminates the last line without creating an extra one. Adding or removing it counts as a change.

Combine any of these under **Options**. Changing a setting cancels pending work and returns to editing. **Reset options** disables all three. Select **Compare** again to apply changes.

- **Ignore empty lines** omits blank and whitespace-only lines while keeping the original line numbers. It compares retained content without line terminators, so `a`, `a\n` and `a\n\n` compare equally. The other options alone still distinguish a missing final newline.
- **Ignore leading/trailing whitespace** trims each line for comparison only. Internal whitespace still matters.
- **Ignore case** uses locale-independent Unicode lowercasing after filtering and trimming. Accents remain significant, and full case folding such as matching ß with SS is unsupported.

The first change is selected automatically. Use **Next Change** (Alt+J) and **Previous Change** (Alt+K) to jump across 250-row pages. Manual paging selects the first change on the page, including a continuation. On pages without changes, the arrows jump to the nearest change in the chosen direction. Switching views keeps the selected change.

**Copy Diff** copies all changes in either view as a unified-style report with three context lines per side of each change. Overlapping and adjacent sections merge. Enabled options appear at the top. When empty lines are ignored, ranges count retained lines. The report is for human review and may be unsuitable for patch tools. Reports over 4 MiB UTF-8 are rejected without truncation.

**Edit** returns to both documents, including ignored content. **Swap** exchanges them. **Clear** asks before removing both texts. All three reset results and navigation while keeping the view and options. Switching tools preserves the documents, settings, completed result, page and active change in that dashboard tab's memory. Reloading or closing the tab discards them. Text Diff sends nothing to a server and needs no website access.

Each input can contain up to 1 MiB of UTF-8 text and 20,000 logical lines. A local worker runs [jsdiff](https://github.com/kpdecker/jsdiff) only on request. It allows up to 2,000 inserted and deleted lines combined, or 20,000 when one side is empty after filtering. The engine has a one-second time budget and the dashboard stops the worker after three seconds. If a limit is reached, both documents remain editable. Try comparing smaller sections.

## UUID Generator

Open **UUID Generator** (`dashboard.html#tool/uuid-generator`) or use the copy icon beside it in the popup. **Generate and copy UUID v4** writes one fresh lowercase, hyphenated UUID without braces to the clipboard. It leaves the popup open and dashboard workspaces untouched.

- Choose **UUID v4** (default) or **UUID v7**, enter a whole quantity from 1 to 1,000, then select **Generate**. **Regenerate** replaces the batch only on success. The results heading shows the actual batch version.
- **Uppercase**, **Hyphens** and **Braces** change the same identifiers immediately. Each row copies just its displayed value. Use the arrow keys, Home or End on a row's copy button to move through the list.
- **Copy All** uses plain text (one per line), a JSON array, comma-separated text or a quoted SQL list. Expand the preview for non-plain formats. Database support for formatted identifiers varies. If clipboard access fails, select the text manually.
- Settings and results stay in memory in the current dashboard tab across navigation. Confirm **Clear** to remove the batch while retaining settings. Reloading or closing the tab discards both. The extension never reads or clears the system clipboard.

Generation uses local Web Crypto. Version 4 uses `crypto.randomUUID()`. [Version 7](https://www.rfc-editor.org/rfc/rfc9562.html#section-5.7) exposes the creation time in Unix milliseconds and uses 74 random bits from `crypto.getRandomValues()`. Within a millisecond the random bits determine sort order. UUIDs are identifiers. Use dedicated security mechanisms for passwords, credentials and authentication tokens.

## Base64 Encoder/Decoder

Open **Base64 Encoder/Decoder** from the popup or catalog (`dashboard.html#tool/base64-converter`). **Encode** converts UTF-8 text locally, including spaces and line breaks. **Decode** returns UTF-8 text. Base64 provides no encryption or confidentiality.

- Standard Base64 uses `+` and `/` with padding enabled by default. Base64URL uses `-` and `_` with padding off. Switching variants reapplies the selected default and clears the old result.
- **Include padding on encode** controls trailing `=` characters. Decode accepts either correct padding or none, ignoring only ASCII spaces, tabs, CR and LF. Select the matching alphabet. Invalid padding, nonzero unused bits and invalid UTF-8 are rejected.
- **Swap** exchanges both editors without converting. **Copy Output** copies the current result on request. Editor labels show UTF-8 sizes in bytes, KiB or MiB. Native textareas may normalize pasted CRLF or CR line endings to LF.
- Input, results and settings stay in this dashboard tab's memory across tool navigation. **Clear** asks before removing content and keeps the current options. Reloading or closing the tab discards all workspaces.

This tool handles text only. It does not import files or preview binary data. Large conversions and rendering long lines may briefly pause editing.

## JWT Decoder

**Signature not verified. Decoded claims are untrusted and must never be used for authorization.**

Choose **JWT Decoder** or open `dashboard.html#tool/jwt-decoder`. Paste one compact token, optionally prefixed with `Bearer `, and select **Decode**. The tool displays the protected header and claims as formatted JSON and the signature as encoded text. **Copy Header** and **Copy Payload** write only the selected output to the clipboard. If copying is blocked, select the text manually.

The decoder expects three unpadded Base64URL segments, UTF-8 JSON objects and a declared algorithm. It rejects duplicate top-level names. Tokens declaring `alg: none` require an empty signature and show an unsecured-token warning. The tool does not check cryptographic signatures, retrieve keys, decrypt JWE, or support nested tokens, critical extensions or detached and unencoded payloads.

Registered claims are optional. Time comparisons use Unix seconds and the dashboard clock at the displayed UTC evaluation time. **Decode** again to refresh them. Dates show local and UTC time at millisecond resolution. The formatted JSON preserves original number tokens, while time comparisons use JavaScript numbers.

Processing stays in the current tab. The original input and last result survive tool navigation independently of JSON Formatter. Editing removes the previous result. Confirm **Clear** to reset this tool, or reload or close the tab to discard all drafts. The app does not persist tokens, send them anywhere or clear the system clipboard. Large inputs may pause editing. Decode accepts up to 4,194,304 input characters and shares the JSON indentation limit below.

## JSON Formatter

Choose **JSON Formatter** in the popup to open `dashboard.html#tool/json-formatter` directly. **Open Dashboard** opens the catalog at `dashboard.html`. Use **All tools** or browser history to navigate. Refreshing a tool URL reopens that tool with an empty workspace.

Paste strict JSON into Input. **Format** adds two-space indentation, **Minify** removes insignificant whitespace and **Validate** checks syntax without replacing existing output. All three accept top-level primitives. The formatter uses native parsing for validation and rewrites whitespace in the original text, preserving numeric precision, escape sequences, member order and duplicate keys.

**Copy Output** writes to the system clipboard only on request. If the browser denies access, select and copy the output manually. Edits invalidate previous output.

Each dashboard tab keeps its own input and output in memory. Returning through **All tools**, Back or Forward restores the exact text, including unfinished drafts. **Clear** asks before discarding input. Confirming resets only this tool. Reloading or closing the tab discards its workspaces. These drafts are temporary and are never written to persistent preferences or shared with the popup. This does not guarantee secure memory erasure or clear the system clipboard.

Large documents can briefly block editing. Formatting stops if indentation alone would exceed 16 Mi characters. Error locations depend on the browser. Comments, trailing commas and JSON5 are unsupported.

## Install from source

Use Node.js 24 LTS and pnpm 10.34.10. The project also accepts Node 22.12+ within the 22.x line or Node 26+. With Corepack installed, you can substitute `corepack pnpm` for `pnpm` in each command to use the pinned version.

```sh
git clone https://github.com/Eqooid/aiob-tools.git
cd aiob-tools
pnpm install --frozen-lockfile
pnpm build
```

Run `git switch --detach v0.1.0` after cloning and before installing to build that exact version. Load the production directory as described below.

For development, run `pnpm dev` after installation. Installation generates WXT types in `.wxt/`. Keep the development server running. If WXT asks you to load the extension manually, follow the steps below with `.output/chrome-mv3-dev/`. Stop the server with Ctrl+C.

## Checks and packaging

| Command | Result |
| --- | --- |
| `pnpm typecheck` | Regenerates WXT types and runs strict TypeScript checks |
| `pnpm test` | Runs Vitest once for all tools, workspaces, navigation, popup actions and tool discovery |
| `pnpm build` | Builds the unpacked Manifest V3 extension in `.output/chrome-mv3/` |
| `pnpm zip` | Builds and packages `.output/aiob-tools-0.1.0-chrome.zip` |

## Load the production build

1. Run `pnpm build`.
2. In Chrome, open `chrome://extensions`. In Edge, open `edge://extensions`.
3. Turn on **Developer mode** and choose **Load unpacked**.
4. Select the `.output/chrome-mv3/` directory containing `manifest.json`. Both browsers use the same build.
5. Pin Aiob Tools in the extensions menu and open the toolbar popup. Tab to **Open Dashboard** and press Enter. Confirm the dashboard opens in a new tab, survives a refresh and follows changes to the system color scheme when **System** is selected.

After rebuilding, use **Reload** on the extension management page and reopen the popup.

### Troubleshooting

- If the browser cannot find the manifest, select the unpacked build directory itself. Extract the ZIP first if using a packaged build.
- If a tool fails to load after an update, copy any drafts you need before reopening the dashboard. A reload discards workspaces.
- If copying fails, select and copy the output manually. The popup UUID action generates a fresh value each time.
- If WXT types are missing, run `pnpm typecheck` after installation to regenerate them.

## Project layout

- `tools/developer/` contains the developer utilities, their definitions, lazy React components and tests.
- `lib/base64.ts` shares alphabet and trailing-bit checks and strict UTF-8 decoding. JWT segments remain unpadded and cannot contain whitespace.
- `lib/json.ts` contains shared token-preserving JSON processing and object inspection.
- `core/dashboard.ts` maps dashboard tool IDs to URL fragments and resolves them through the registry.
- `core/search.ts` and `components/shared/ToolSearch.tsx` share filtering, keyboard selection and highlighting between the popup and the dashboard's `CommandPalette.tsx`.
- `core/registry/` contains tool metadata types, the registration list, discovery functions and tests.
- `core/favorites.ts` validates IDs and serializes toggles with a Web Lock shared by extension pages. `hooks/useFavorites.ts` subscribes once per visible list and displays confirmed changes.
- `entrypoints/popup/` contains the React toolbar UI, navigation helper and tests.
- `entrypoints/dashboard/` builds the independent `dashboard.html` page.
- `entrypoints/sidepanel/` hosts Page Inspector, Link Extractor and Image Extractor with the window-scoped tab observer in `core/active-tab.ts`.
- `components/` contains the shared identity and a customized shadcn/ui Button. `components.json` configures aliases and `lib/utils.ts` merges classes.
- `assets/styles/globals.css` defines shared Tailwind CSS v4 tokens and native color schemes.
- `public/icon/` contains local PNG icons.
- `wxt.config.ts` configures WXT, React, Vite, Tailwind and Manifest V3. All interfaces use Lucide React icons.

## Tool registry

The production `toolRegistry` in `core/registry/registry.ts` reads an explicit list of tools defined in source code. Each `ToolDefinition` in `types.ts` has a stable kebab-case ID, display name, description, category, Lucide icon reference, keywords, supported execution interfaces and a typed `loadComponent` function. All fields are readonly.

- Categories include `developer`, `browser`, `inspector`, `network`, `content`, `media`, `productivity` and `ai`.
- Interfaces include `popup`, `dashboard` and `sidepanel`. Page Inspector, Link Extractor and Image Extractor run exclusively in the Side Panel.

Use `getAllTools()`, `getToolsByCategory(category)` or `getToolsByInterface(target)` on `toolRegistry` to list tools in registration order. `getToolById(id)` matches an exact, case-sensitive ID and returns `undefined` when absent.

`searchTools(query)` trims the query and matches case-insensitive substrings in names and keywords. Blank queries return all tools. Each match appears once in registration order.

### Adding a tool

Create a module under `tools/<category>/<tool-id>/`. Keep processing in a separate TypeScript file and test it with adjacent Vitest `*.test.ts` files. Cover invalid input, boundaries and representative round trips where applicable.

Follow [JSON Formatter's definition](tools/developer/json-formatter/definition.ts). Export metadata with `satisfies ToolDefinition` and a literal loader such as `loadComponent: () => import('./JsonFormatter')`. The component module must export its React component as default. Import the definition into `registry.ts` and add it to `registeredTools`. Duplicate IDs fail at registry creation.

Registered tools with the `dashboard` interface automatically appear in both search interfaces. The dashboard uses React lazy loading and Suspense. Hash values select registered dashboard IDs and never supply import paths.

For a Side Panel tool, include `sidepanel` in `interfaces` and register its definition with a literal component loader as above. The selector groups tools by category in registration order. A panel-only tool may opt into popup shortcuts, dashboard guidance and favorites with `panelShortcut: true`. Tools supporting both dashboard and panel open from the catalog in the dashboard. Clean up listeners and pending work on unmount.

Declare `interfaces: ['dashboard']` for a dashboard utility and include common synonyms in `keywords`. Verify discovery and order in `core/registry/registry.test.ts` and run the checks above. Reuse the shared Button, semantic colors, labels and keyboard focus styles. Review browser API requirements before adding permissions and inspect the generated manifest. Keep tool input out of preferences and logs.

For an optional popup action, add a `quickAction` with an accessible `label`, Lucide `icon` and async `execute()` returning `{ message, error }`. Follow [UUID Generator](tools/developer/uuid-generator/definition.ts). Keep the action independent of dashboard UI and start clipboard writes directly during activation.

To retain a draft across navigation, add the tool's stable ID and state shape to `ToolWorkspaces` in `core/workspace.tsx`. Call `useToolWorkspace(id, initialState)` in the tool component and update the returned state like React state. Keep transient feedback and pending operations local. Tools without drafts can skip the hook.

## Privacy and limitations

Published v0.1.0 requests only `storage`. The unreleased build also requests `sidePanel`, `activeTab` and `scripting` as described above. WXT saves favorite tool IDs under `local:favoriteToolIds` and the selected appearance under `local:themePreference` in local extension storage. Both preferences survive restarts and normal updates in the same browser profile. Open pages observe changes automatically. There is no cloud sync. Clearing extension data or uninstalling the extension can remove both preferences.

Search queries, workspace contents, generated values and clipboard data are never saved by the extension. It opens its packaged dashboard with the tabs API and has no host permissions, persistent content scripts, extension service worker or analytics. Optional Image Extractor thumbnails can send requests directly to image hosts as described above.

WXT adds a worker, localhost access, development CSP settings and the tabs permission for local reloading in development. Use the production directory for permission checks.

Only Chrome and Edge are targeted. Each dashboard launcher opens a new tab.
