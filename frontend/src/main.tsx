import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { initialLanguage } from './i18n'
import './styles.css'

const language = initialLanguage()
document.documentElement.lang = language

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App startingLanguage={language} />
  </StrictMode>,
)
