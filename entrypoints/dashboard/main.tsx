import { themeReady } from '@/hooks/useTheme'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@/assets/styles/globals.css'
import { WorkspaceProvider } from '@/core/workspace'
import App from './App'

void themeReady.then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <WorkspaceProvider>
        <App />
      </WorkspaceProvider>
    </StrictMode>,
  )
})
