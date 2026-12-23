import './Global.css'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import { abrirNaVisaoGeral } from './utils/abertura'

abrirNaVisaoGeral()

createRoot(document.getElementById('root')).render(
  <App />
)
