import { BrowserRouter, Route, Routes } from 'react-router-dom'
import Sidebar from './Components/Sidebar'
import Dashboard from './Pages/Dashboard'
import AdicionarGasto from './Pages/AdicionarGasto'
import Analises from './Pages/Analises'
import Metas from './Pages/Metas'
import Configuracoes from './Pages/Configuracoes'
import NotFound from './Pages/NotFound'


export default function Router() {
  return (
    <BrowserRouter>
      <Sidebar />
      <div className="main-content">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/adicionar" element={<AdicionarGasto />} />
          <Route path="/editar/:id" element={<AdicionarGasto />} />
          <Route path="/analises" element={<Analises />} />
          <Route path="/metas" element={<Metas />} />
          <Route path="/configuracoes" element={<Configuracoes />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </div>
    </BrowserRouter>
  )
}
