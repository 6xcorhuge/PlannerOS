import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ErrorBoundary } from './components/common/ErrorBoundary'

// App installée sur iPhone ou iPad (écran d'accueil) : voir html.ios-app dans index.css
if ((navigator as Navigator & { standalone?: boolean }).standalone) document.documentElement.classList.add('ios-app')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
