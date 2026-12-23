import { NavLink } from 'react-router-dom'
import { useFinance } from '../contexts/useFinance'
import { useAuth } from '../contexts/useAuth'
import { formatCurrency } from '../utils/formatters'
import {
  MdOutlineSpaceDashboard,
  MdOutlineReceiptLong,
  MdAdd,
  MdOutlineInsights,
  MdOutlineFlag,
  MdOutlineCreditCard,
  MdOutlineSettings,
  MdLogout,
  MdCalculate,
} from 'react-icons/md'
import { useState } from 'react'
import { HiMenu, HiX } from 'react-icons/hi'
import ProfilePhoto from './ProfilePhoto'
import Calculator from './Calculator'
import './Sidebar.css'

const navItems = [
  { path: '/', icon: <MdOutlineSpaceDashboard />, label: 'Visão geral' },
  { path: '/lancamentos', icon: <MdOutlineReceiptLong />, label: 'Lançamentos' },
  { path: '/adicionar', icon: <MdAdd />, label: 'Adicionar gasto' },
  { path: '/analises', icon: <MdOutlineInsights />, label: 'Análises' },
  { path: '/metas', icon: <MdOutlineFlag />, label: 'Metas' },
  { path: '/parcelas', icon: <MdOutlineCreditCard />, label: 'Parcelas' },
  { path: '/configuracoes', icon: <MdOutlineSettings />, label: 'Configurações' },
]

const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(new Date())

export default function Sidebar() {
  const { getTotalExpenses } = useFinance()
  const { user, signOut } = useAuth()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [calcOpen, setCalcOpen] = useState(false)

  const toggleCalculator = () => {
    setCalcOpen((open) => !open)
    setMobileOpen(false) // no celular, fecha o menu para a calculadora aparecer
  }

  const totalExpenses = getTotalExpenses()
  const userName = user?.user_metadata?.name || user?.email?.split('@')[0] || ''

  const handleSignOut = async () => {
    setSigningOut(true)
    try {
      await signOut() // o Router manda para /login quando a sessão acaba
    } catch (err) {
      console.error('Erro ao sair:', err)
      setSigningOut(false)
    }
  }

  return (
    <>
      <button
        className="sidebar-toggle"
        onClick={() => setMobileOpen(!mobileOpen)}
        aria-label={mobileOpen ? 'Fechar menu' : 'Abrir menu'}
        aria-expanded={mobileOpen}
      >
        {mobileOpen ? <HiX /> : <HiMenu />}
      </button>

      {mobileOpen && (
        <div className="sidebar-overlay" onClick={() => setMobileOpen(false)} />
      )}

      <aside className={`sidebar ${mobileOpen ? 'sidebar--open' : ''}`}>
        <div className="sidebar__brand">
          <span className="sidebar__mark" aria-hidden="true">R</span>
          <span className="sidebar__name">RibeiroFinance</span>
        </div>

        <ProfilePhoto
          userId={user?.id}
          name={userName}
          email={user?.email}
          photoUrl={user?.user_metadata?.avatar_url}
        />

        <div className="sidebar__middle">
          <nav className="sidebar__nav" aria-label="Principal">
            {navItems.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/'}
                title={item.label}
                className={({ isActive }) =>
                  `sidebar__link ${isActive ? 'sidebar__link--active' : ''}`
                }
                onClick={() => setMobileOpen(false)}
              >
                <span className="sidebar__icon">{item.icon}</span>
                <span className="sidebar__label">{item.label}</span>
              </NavLink>
            ))}
          </nav>

          {/* Ferramentas: separadas das páginas por uma linha */}
          <div className="sidebar__tools">
            <button
              type="button"
              className={`sidebar__link sidebar__tool ${calcOpen ? 'sidebar__tool--on' : ''}`}
              onClick={toggleCalculator}
              aria-pressed={calcOpen}
              title={calcOpen ? 'Fechar calculadora' : 'Abrir calculadora'}
            >
              <span className="sidebar__icon"><MdCalculate /></span>
              <span className="sidebar__label">Calculadora</span>
            </button>
          </div>
        </div>

        <div className="sidebar__total">
          <span className="sidebar__total-label">Gasto em {monthName}</span>
          <span className={`sidebar__total-value ${totalExpenses > 0 ? 'money-out' : ''}`}>{formatCurrency(totalExpenses)}</span>
        </div>

        <button
          type="button"
          className="sidebar__logout"
          onClick={handleSignOut}
          disabled={signingOut}
          title="Sair da conta"
        >
          <span className="sidebar__icon"><MdLogout /></span>
          <span className="sidebar__label">{signingOut ? 'Saindo…' : 'Sair'}</span>
        </button>
      </aside>

      {/* Fora do <aside>: no celular o menu se move, e a calculadora não deve ir junto */}
      {calcOpen && <Calculator onClose={() => setCalcOpen(false)} />}
    </>
  )
}
