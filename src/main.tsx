import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App.tsx'
import { applySettings } from './lib/settings.ts'
import { prepareHistory } from './lib/nav.ts'
import { startAccount } from './lib/account.ts'
import './lib/install.ts'
import './styles.css'

applySettings()
prepareHistory()
startAccount()
createRoot(document.getElementById('root')!).render(<StrictMode><HashRouter><App /></HashRouter></StrictMode>)
