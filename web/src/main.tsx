import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import '@fontsource-variable/plus-jakarta-sans/wght.css'
import './i18n'
import './index.css'

// terapkan tema sebelum render pertama supaya tidak berkedip
const saved = localStorage.getItem('olahpdf.theme')
if (saved === 'dark' || (!saved && window.matchMedia?.('(prefers-color-scheme: dark)').matches)) {
  document.documentElement.classList.add('dark')
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
