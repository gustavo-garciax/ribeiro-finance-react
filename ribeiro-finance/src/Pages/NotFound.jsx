import { Link } from 'react-router-dom'
import './NotFound.css'

export default function NotFound() {
  return (
    <div className="nf">
      <p className="nf-code" aria-hidden="true">404</p>
      <h1 className="nf-title">Esta página não existe</h1>
      <p className="nf-text">O endereço pode estar errado ou a página foi removida.</p>
      <Link to="/" className="btn btn-primary">Ir para a visão geral</Link>
    </div>
  )
}
