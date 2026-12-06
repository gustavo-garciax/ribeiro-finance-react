import { AuthProvider } from './contexts/AuthContext'
import Router from './Router'

// O FinanceProvider agora fica dentro do Router (RequireAuth),
// para os dados só carregarem depois do login.
function App() {
  return (
    <AuthProvider>
      <Router />
    </AuthProvider>
  )
}

export default App
