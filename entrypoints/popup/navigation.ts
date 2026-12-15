import { browser } from 'wxt/browser'

export async function openDashboard() {
  const url = browser.runtime.getURL('/dashboard.html')
  await browser.tabs.create({ url })
}
