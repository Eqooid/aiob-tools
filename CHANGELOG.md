# Changelog

## Unreleased

- Fixed Image Extractor rejecting valid AVIF thumbnails with minor version and compatible brand data.
- Image Extractor now keeps the browser-selected image when its original `src` is malformed, unsupported, oversized or contains credentials. The unsafe value is omitted before extraction results leave the page.
- Image Extractor now omits unsafe, ambiguous or oversized `srcset` metadata before it reaches the panel or CSV. Valid primary image URLs remain available.
- Added Image Extractor to the Side Panel with local image metadata, list and grid views, filters, selection and TXT or CSV export. Optional thumbnails contact eligible image hosts only after opt-in for the current snapshot.
- Fixed failed Side Panel opens switching tools and delayed popup requests overriding manual selections.
- Replaced Side Panel tabs with a searchable, keyboard-accessible tool selector and added window-specific popup navigation.
- Added Link Extractor to the Side Panel with local filtering, duplicate hiding, selection, copying and TXT or CSV export.
- Added Regex Tester for local JavaScript matching, highlighted results, capture groups and replacement previews.
- Added Timestamp Converter with Unix units through nanoseconds, ISO 8601, .NET UTC ticks, calendar input and time zone comparison.
- Fixed URL Parser edits losing the original line endings of multiline query keys and values.
- Added URL Parser & Query Editor for inspecting URLs, editing ordered query parameters with repeated keys and converting URI text locally.
- Added exact URL duplicate detection in Tab Manager with protected tabs, manual selection and confirmed cleanup across windows.
- Fixed Tab Manager hiding valid titles with issue numbers and ordinary punctuation in the tab list and search results.
- Added Tab Manager under Browser Tools with optional tab access, local search, live window groups and individual switch, pin, mute and confirmed close actions.
- Fixed inconsistent end-of-file markers on unchanged lines in Text Diff clipboard reports when Ignore empty lines is enabled.
- Switch Text Diff to Unified view, ignore case, edge whitespace or empty lines, jump between changes and copy a unified report. Returning to the tool restores your view, options, page and selected change.
- Compare texts locally in the dashboard with Text Diff. Review aligned changes, line numbers and final newline differences, then return to editing without losing either draft.
- Fixed Page Inspector counts for whitespace-padded form methods, input types, lazy loading and new-tab targets. Link tokens and URLs now preserve nonbreaking spaces.
- Expand Headings, Links, Images, Forms and Iframes in Page Inspector. Copy JSON includes the heading outline, aggregate counts and partial-result flags. No additional permissions are required.
- Inspect document, standard HTML, Open Graph and Twitter Card metadata in the Side Panel. Use Inspect Again for dynamic pages and Copy JSON to export a formatted snapshot.
- Add `scripting` for manual, read-only inspection of the authorized main frame. Snapshots stay in memory and clear on detected navigation or access changes.
- Open a window-specific Side Panel from the popup to view the current page title, hostname, URL, protocol and loading status. Refresh the details or copy the URL on request.
- The development build adds `sidePanel` and temporary `activeTab` access. Page information stays in memory.

## 0.1.0 — 2026-12-18

### Added

- Launch tools from the popup or browse the catalog in the full-page dashboard. Search by name or keyword and open the command palette with Ctrl+K or Cmd+K.
- Format, minify and validate JSON while preserving numeric tokens, escapes and duplicate keys.
- Inspect JWT headers, payloads and registered claims locally.
- Encode and decode UTF-8 text with Base64 or Base64URL.
- Generate batches of up to 1,000 UUIDs using v4 or v7 and copy them in multiple formats. Generate and copy a single v4 UUID directly from the popup.
- Star frequently used tools and choose System, Light or Dark. Preferences update across the popup and open dashboards.
- Keep drafts and results in memory while switching tools in a dashboard tab.

### Accessibility

- Stronger borders make the search fields, Base64 variant selector and UUID settings easier to identify in both themes.
- Navigate by keyboard with visible focus. Focus returns to a nearby control after removing a favorite or dismissing a menu.

### Privacy

- Tools process data locally. The only permission, `storage`, saves favorite IDs and the theme preference in the current profile.

### Known limitations

- System colors can briefly appear while the saved theme loads.
- Decoding a JWT does not verify its signature.
- Reloading or closing the dashboard discards its workspaces.
