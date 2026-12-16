import { browser } from 'wxt/browser'
import { toolHash } from '../../core/dashboard'

export async function openDashboard(id?: string) {
  const hash = id === undefined ? '' : toolHash(id)
  const url = browser.runtime.getURL('/dashboard.html') + hash
  await browser.tabs.create({ url })
}
