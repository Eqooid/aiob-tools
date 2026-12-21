import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'wxt'

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifestVersion: 3,
  manifest: ({ command }) => ({
    name: 'Aiob Tools',
    permissions: ['storage', 'activeTab', 'scripting'],
    // WXT already declares tabs for its development reload server.
    optional_permissions: command === 'serve' ? [] : ['tabs'],
  }),
  vite: () => ({ plugins: [tailwindcss()] }),
})
