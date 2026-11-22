import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { I18nProvider } from './i18n'
import { AppProvider } from './store/app'
import { CloudProvider } from './store/cloud'
import './index.css'
import { initPwa } from './services/pwa'

initPwa()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProvider>
      <I18nProvider>
        <CloudProvider>
          <App />
        </CloudProvider>
      </I18nProvider>
    </AppProvider>
  </StrictMode>,
)
