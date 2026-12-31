import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import './index.css'
import { startSound } from './lib/sound'

// Matches Vite's base, so routes work under /math-me/ on GitHub Pages.
const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/'

startSound()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter basename={basename}>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
