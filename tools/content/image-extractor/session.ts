import { browser } from 'wxt/browser'
import type { observeActiveTab, ReadyPage } from '@/core/active-tab'
import { saveFile, type Format } from '../../../lib/export-file'
import { extractImages, limits } from './extract-images'
import { destination, parseResults, type Results, type ImageRecord } from './images'
import { csv, plain } from './export-images'

export type Observer = Pick<ReturnType<typeof observeActiveTab>, 'verify' | 'isCurrent'>
export type State = { results?: Results; busy?: boolean; message?: string; failed?: boolean }
export const changed = 'The active page changed. Extract images again.'

export function imageSession(observer: Observer, page: ReadyPage, epoch: number, render: (state: State) => void) {
  let revision = 0
  let results: Results | undefined
  const current = (id: number) => id === revision && observer.isCurrent(page, epoch)

  function clear() {
    revision++
    results = undefined
    render({})
  }

  async function extract() {
    const id = ++revision
    if (!current(id)) return
    results = undefined
    if (!destination(page.url)) return render({ failed: true, message: 'Unsupported or oversized page address.' })
    render({ busy: true })
    try {
      if (!await observer.verify(page, epoch) || !current(id)) return
      const frames = await browser.scripting.executeScript({
        target: { tabId: page.tabId, frameIds: [0] }, world: 'ISOLATED',
        func: extractImages, args: [page.url, limits],
      })
      if (!current(id) || !await observer.verify(page, epoch) || !current(id)) return
      const frame = frames[0]
      if (frame?.result === null) return render({ failed: true, message: changed })
      if (frames.length === 1 && frame?.frameId === 0) results = parseResults(frame.result)
      render(results ? { results } : { failed: true, message: 'Could not read image metadata.' })
    } catch {
      if (current(id)) render({ failed: true, message:
        'Could not extract images. Click the Aiob Tools toolbar icon on this page and retry. Some pages restrict access.' })
    }
  }

  function resetAction() {
    revision++
    render({ results })
  }

  async function act(action: 'Copy' | 'Open' | Format, rows: ImageRecord[]) {
    if (!results || !rows.length || (action === 'Open' && rows.length !== 1)) return
    const id = ++revision
    try {
      if (!current(id) || !await observer.verify(page, epoch) || !current(id)) return
      const snapshot = new Set(results.images)
      if (!rows.every(row => snapshot.has(row) && destination(row.url))) return
      let message: string
      if (action === 'Open') {
        await browser.tabs.create({ windowId: page.windowId, active: false, url: rows[0]!.url })
        message = 'Opened in a background tab.'
      } else if (action === 'Copy') {
        await navigator.clipboard.writeText(plain(rows))
        message = rows.length === 1 ? 'Copied 1 URL' : 'Copied ' + rows.length + ' URLs'
      } else {
        saveFile('images', action, action === 'CSV' ? csv(rows) : plain(rows))
        message = action + ' download requested.'
      }
      if (current(id)) render({ results, message })
    } catch {
      if (current(id)) render({ results, failed: true, message: action === 'Copy' ? 'Copy failed.'
        : action === 'Open' ? 'Could not open this image.' : 'Unable to prepare the export.' })
    }
  }
  return { extract, act, resetAction, clear }
}

export type Session = ReturnType<typeof imageSession>
