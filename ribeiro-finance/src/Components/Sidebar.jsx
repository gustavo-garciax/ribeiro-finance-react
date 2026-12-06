import { NavLink } from 'react-router-dom'
import { useFinance } from '../contexts/useFinance'
import { formatCurrency } from '../utils/formatters'
import {
  MdOutlineSpaceDashboard,
  MdAdd,
  MdOutlineInsights,
  MdOutlineFlag,
  MdOutlineSettings,
} from 'react-icons/md'
import { useState } from 'react'
import { HiMenu, HiX } from 'react-icons/hi'
import ProfilePhoto from './ProfilePhoto'
import './Sidebar.css'

const navItems = [
  { path: '/', icon: <MdOutlineSpaceDashboard />, label: 'Visão geral' },
  { path: '/adicionar', icon: <MdAdd />, label: 'Adicionar gasto' },
  { path: '/analises', icon: <MdOutlineInsights />, label: 'Análises' },
  { path: '/metas', icon: <MdOutlineFlag />, label: 'Metas' },
  { path: '/configuracoes', icon: <MdOutlineSettings />, label: 'Configurações' },
]

const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(new Date())

export default function Sidebar() {
  const { getTotalExpenses } = useFinance()
  const [mobileOpen, setMobileOpen] = useState(false)

  const totalExpenses = getTotalExpenses()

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

        <ProfilePhoto />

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

        <div className="sidebar__total">
          <span className="sidebar__total-label">Gasto em {monthName}</span>
          <span className={`sidebar__total-value ${totalExpenses > 0 ? 'money-out' : ''}`}>{formatCurrency(totalExpenses)}</span>
        </div>
      </aside>
    </>
  )
}
