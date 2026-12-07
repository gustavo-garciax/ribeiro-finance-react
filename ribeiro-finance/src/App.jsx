import { AuthProvider } from './contexts/AuthContext'
import { ThemeProvider } from './contexts/ThemeContext'
import Router from './Router'

// O FinanceProvider agora fica dentro do Router (RequireAuth),
// para os dados só carregarem depois do login.
function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <Router />
      </AuthProvider>
    </ThemeProvider>
  )
}

export default App
