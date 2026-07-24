import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource/press-start-2p'
import '@fontsource/vt323'
import './styles/theme.css'
import { App } from './App.tsx'
import { ErrorBoundary } from './components/ErrorBoundary.tsx'
import { DbGate } from './components/DbGate.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <DbGate>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </DbGate>
    </ErrorBoundary>
  </StrictMode>,
)
