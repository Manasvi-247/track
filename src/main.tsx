import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AntdProvider } from './theme/AntdProvider'
// Self-hosted so the app keeps its typography offline.
import '@fontsource-variable/inter'
import 'lenis/dist/lenis.css'
import './index.css'

const container = document.getElementById('root')
if (!container) throw new Error('Root element #root is missing from index.html')

createRoot(container).render(
  <StrictMode>
    <AntdProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </AntdProvider>
  </StrictMode>,
)
