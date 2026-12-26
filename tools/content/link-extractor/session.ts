import { browser } from 'wxt/browser'
import type { observeActiveTab, ReadyPage } from '@/core/active-tab'
import { extractLinks, limits } from './extract-links'
import { canOpen, destination, parseResults, type Link, type Results } from './links'
import { download, plain, type Format } from './export-links'

export type Observer = Pick<ReturnType<typeof observeActiveTab>, 'isCurrent' | 'verify'>
export type State = { results?: Results; busy?: boolean; message?: string; failed?: boolean }
export type Action = 'Copy' | 'Open' | Format
export const changed = 'The active page changed. Extract links again.'

export function linkSession(observer: Observer, page: ReadyPage, epoch: number, render: (state: State) => void) {
  let request = 0
  let results: Results | undefined
  const current = (id: number) => request === id && observer.isCurrent(page, epoch)
  async function verify(id: number) {
    return current(id) && await observer.verify(page, epoch) && current(id)
  }

  function clear() {
    request++
    results = undefined
    render({})
  }

  async function extract() {
    const id = ++request
    if (!current(id)) return
    results = undefined
    if (page.url.length > limits.url) return render({ failed: true, message: 'This page address is too long.' })
    render({ busy: true })
    if (!await verify(id)) return
    try {
      const frames = await browser.scripting.executeScript({
        target: { tabId: page.tabId, frameIds: [0] },
        world: 'ISOLATED',
        func: extractLinks,
        args: [page.url, limits],
      })
      if (!await verify(id)) return
      const frame = frames[0]
      if (frame?.result === null) return render({ failed: true, message: changed })
      if (frames.length === 1 && frame?.frameId === 0) results = parseResults(frame.result, page.url)
      if (!results) return render({ failed: true, message: 'Could not extract links from this page.' })
      render({ results })
    } catch {
      if (await verify(id)) render({ failed: true,
        message: 'Could not extract links. Click the Aiob Tools toolbar icon on this page and retry. Some pages restrict access.' })
    }
  }

  function resetAction() {
    request++
    render({ results })
  }

  async function act(action: Action, links: Link[]) {
    if (!results || !links.length) return
    const id = ++request
    if (!await verify(id)) return
    const snapshot = new Set(results.links)
    if (links.length > snapshot.size || !links.every(link => snapshot.has(link) && destination(link.url))) return
    let message: string
    try {
      if (action === 'Open') {
        const link = links[0]
        if (links.length !== 1 || !link || !canOpen(link.url)) return
        await browser.tabs.create({ windowId: page.windowId, url: link.url, active: false })
        message = 'Opened in a background tab.'
      } else if (action === 'Copy') {
        await navigator.clipboard.writeText(plain(links))
        message = links.length === 1 ? 'Copied 1 URL' : 'Copied ' + links.length + ' URLs'
      } else {
        download(links, action)
        message = action + ' download requested.'
      }
      if (current(id)) render({ results, message })
    } catch {
      if (current(id)) render({ results, failed: true, message: action === 'Open' ? 'Could not open this link.'
        : action === 'Copy' ? 'Copy failed.' : 'Unable to prepare the export.' })
    }
  }

  return { extract, clear, act, resetAction }
}

export type Session = ReturnType<typeof linkSession>
