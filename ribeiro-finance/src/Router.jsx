import { useEffect } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes, useNavigate } from 'react-router-dom'
import { useAuth } from './contexts/useAuth'
import { FinanceProvider } from './contexts/FinanceContext'
import { aoVoltarDepoisDeUmTempo } from './utils/abertura'
import Sidebar from './Components/Sidebar'
import Assistente from './Components/Assistente'
import Dashboard from './Pages/Dashboard'
import AdicionarGasto from './Pages/AdicionarGasto'
import Analises from './Pages/Analises'
import Lancamentos from './Pages/Lancamentos'
import Metas from './Pages/Metas'
import Parcelas from './Pages/Parcelas'
import Configuracoes from './Pages/Configuracoes'
import NotFound from './Pages/NotFound'
import Login from './Pages/Login'

function AuthLoading() {
  return <div className="auth-loading">Carregando…</div>
}

// Só deixa passar quem está logado; os outros vão para /login
function RequireAuth() {
  const { user, loading } = useAuth()
  const navigate = useNavigate()

  useEffect(() => aoVoltarDepoisDeUmTempo(() => navigate('/')), [navigate])

  if (loading) return <AuthLoading />
  if (!user) return <Navigate to="/login" replace />

  // key: se outra pessoa entrar, os dados do usuário anterior são descartados
  return (
    <FinanceProvider key={user.id}>
      <Sidebar />
      <div className="main-content">
        <Outlet />
      </div>
      <Assistente />
    </FinanceProvider>
  )
}

// Quem já está logado não precisa ver a tela de login: vai para a Visão geral
function PublicOnly({ children }) {
  const { user, loading } = useAuth()

  if (loading) return <AuthLoading />
  if (user) return <Navigate to="/" replace />
  return children
}

export default function Router() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<PublicOnly><Login /></PublicOnly>} />

        <Route element={<RequireAuth />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/adicionar" element={<AdicionarGasto />} />
          <Route path="/editar/:id" element={<AdicionarGasto />} />
          <Route path="/lancamentos" element={<Lancamentos />} />
          <Route path="/analises" element={<Analises />} />
          <Route path="/metas" element={<Metas />} />
          <Route path="/parcelas" element={<Parcelas />} />
          <Route path="/configuracoes" element={<Configuracoes />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
