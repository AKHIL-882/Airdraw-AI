import { setVolume } from './audio/engine'
import { getSettings } from './settings'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {})
}
setVolume(getSettings().volume)

// After a redeploy an open page still asks for the old file names. Reload once to pick up the new ones.
addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('airdraw.reloaded') ?? 0)
  if (Date.now() - last < 30_000) return
  event.preventDefault()
  sessionStorage.setItem('airdraw.reloaded', String(Date.now()))
  location.reload()
})
