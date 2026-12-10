import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/geist'
import '@fontsource-variable/fraunces'
import './styles.css'
import { App } from './App'

createRoot(document.getElementById('root')!).render(
  <BrowserRouter><App /></BrowserRouter>,
)
