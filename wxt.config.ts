import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'wxt'

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifestVersion: 3,
  manifest: { name: 'Aiob Tools', permissions: ['storage', 'activeTab', 'scripting'] },
  vite: () => ({ plugins: [tailwindcss()] }),
})
