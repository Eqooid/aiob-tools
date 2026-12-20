import { browser } from 'wxt/browser'
import type { observeActiveTab, ReadyPage } from '../../../core/active-tab'
import { inspectDocument } from './inspect-document'
import { fields, type DocumentSnapshot, type PageInspection } from './types'
import { validStructure } from './validate-structure'

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function validUrl(value: string) {
  if (value.length > 8192) return false
  try {
    const url = new URL(value)
    return url.href === value && ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password
  } catch {
    return false
  }
}

function validFields(value: unknown, keys: readonly string[]) {
  return record(value) && Object.entries(value).every(([key, item]) => {
    if (!keys.includes(key) || typeof item !== 'string') return false
    if (['url', 'canonical', 'icon', 'og:url', 'twitter:image'].includes(key)) return validUrl(item)
    if (key === 'width' || key === 'height') return /^[1-9]\d{0,8}$/.test(item)
    return item.length <= 4096
  })
}

export function validSnapshot(value: unknown, url: string): value is DocumentSnapshot {
  if (!record(value) || Object.keys(value).length !== 6 || !validStructure(value.structure) ||
      typeof value.truncated !== 'boolean' || typeof value.omittedUrls !== 'boolean') return false
  const { overview, metadata, social, structure, ...flags } = value
  if (!record(overview) || overview.url !== url || Object.keys(overview).length !== 5 ||
      !validFields(overview, ['url', 'title', 'language', 'charset', 'doctype']) ||
      !validFields(metadata, [...fields.metadata, 'canonical', 'icon']) ||
      !record(social) || Object.keys(social).length !== 2 || !record(social.openGraph) ||
      !validFields(social.twitter, fields.twitter)) return false
  const { images, ...graph } = social.openGraph
  return validFields(graph, fields.openGraph) && Array.isArray(images) && images.length <= 10 &&
    images.every(image => record(image) && typeof image.url === 'string' &&
      validFields(image, ['url', 'alt', 'width', 'height'])) &&
    new TextEncoder().encode(JSON.stringify({ overview, metadata, social, ...flags })).length <= 128 * 1024 &&
    new TextEncoder().encode(JSON.stringify({
      ...value, overview: { ...overview, hostname: new URL(url).hostname, protocol: 'HTTPS', status: 'Complete' },
    }, null, 2)).length <= 256 * 1024
}

export type InspectionState = {
  busy?: 'inspect' | 'copy'
  snapshot?: PageInspection
  message?: string
  failed?: boolean
}

type Observer = ReturnType<typeof observeActiveTab>

// One session per observed navigation. A title change keeps the same session.
export function inspectionSession(observer: Observer, page: ReadyPage, epoch: number,
  render: (state: InspectionState) => void) {
  let state: InspectionState = {}
  const current = () => observer.isCurrent(page, epoch)
  function show(next: InspectionState) {
    if (!current()) return
    state = next
    render(state)
  }

  async function inspect() {
    if (state.busy || !current()) return
    if (page.url.length > 8192) {
      return show({ failed: true, message: 'This page address is too long to inspect.' })
    }
    show({ ...state, message: undefined, failed: false, busy: 'inspect' })
    if (!await observer.verify(page, epoch) || !current()) return
    try {
      const results = await browser.scripting.executeScript({
        target: { tabId: page.tabId, frameIds: [0] },
        world: 'ISOLATED',
        func: inspectDocument,
        args: [page.url, fields],
      })
      if (!await observer.verify(page, epoch) || !current()) return
      const result = results[0]?.result
      if (result === null || (result?.overview?.url && result.overview.url !== page.url)) {
        return show({ failed: true, message: 'The active page changed. Inspect again.' })
      }
      if (results.length !== 1 || results[0]?.frameId !== 0 || !validSnapshot(result, page.url)) {
        return show({ failed: true, message: 'Could not inspect this page.' })
      }
      const { hostname, protocol, status } = page
      show({
        snapshot: { ...result, overview: { ...result.overview, hostname, protocol, status: status ?? 'Unknown' } },
        message: 'Inspection complete.',
      })
    } catch {
      if (await observer.verify(page, epoch)) {
        show({ failed: true, message: 'Could not inspect this page. Click the Aiob Tools toolbar icon, then refresh here. Some pages restrict access.' })
      }
    }
  }

  async function copy() {
    const { snapshot } = state
    if (!snapshot || state.busy || !current()) return
    show({ snapshot, busy: 'copy' })
    if (!await observer.verify(page, epoch) || !current()) return
    try {
      await navigator.clipboard.writeText(JSON.stringify(snapshot, null, 2))
      show({ snapshot, message: 'JSON copied.' })
    } catch {
      show({ snapshot, failed: true, message: 'Could not copy JSON.' })
    }
  }

  return { inspect, copy }
}
