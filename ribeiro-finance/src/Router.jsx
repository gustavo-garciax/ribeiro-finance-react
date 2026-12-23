import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './contexts/useAuth'
import { FinanceProvider } from './contexts/FinanceContext'
import Sidebar from './Components/Sidebar'
import { AssistenteFlutuante } from './Components/Assistente'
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
  const location = useLocation()

  if (loading) return <AuthLoading />
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />

  // key: se outra pessoa entrar, os dados do usuário anterior são descartados
  return (
    <FinanceProvider key={user.id}>
      <Sidebar />
      <div className="main-content">
        <Outlet />
      </div>
      <AssistenteFlutuante />
    </FinanceProvider>
  )
}

// Quem já está logado não precisa ver a tela de login
function PublicOnly({ children }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <AuthLoading />
  if (user) {
    const destino = location.state?.from?.pathname || '/'
    return <Navigate to={destino} replace />
  }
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
