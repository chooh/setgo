import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Шрифты лежат в сборке, а не на Google Fonts — приложение работает офлайн.
// Только нужные начертания и наборы символов, чтобы не раздувать precache.
import '@fontsource/oswald/cyrillic-500.css'
import '@fontsource/oswald/cyrillic-600.css'
import '@fontsource/oswald/cyrillic-700.css'
import '@fontsource/oswald/latin-500.css'
import '@fontsource/oswald/latin-600.css'
import '@fontsource/oswald/latin-700.css'
import '@fontsource/oswald/latin-ext-500.css'
import '@fontsource/oswald/latin-ext-600.css'
import '@fontsource/oswald/latin-ext-700.css'
import '@fontsource/manrope/cyrillic-500.css'
import '@fontsource/manrope/cyrillic-700.css'
import '@fontsource/manrope/cyrillic-800.css'
import '@fontsource/manrope/latin-500.css'
import '@fontsource/manrope/latin-700.css'
import '@fontsource/manrope/latin-800.css'
import '@fontsource/manrope/latin-ext-500.css'
import '@fontsource/manrope/latin-ext-700.css'
import '@fontsource/manrope/latin-ext-800.css'
import './styles.css'
import { App } from './App'
import { installPressFeedback } from './press'
import { fitToScreen } from './viewport'

fitToScreen()
installPressFeedback()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
