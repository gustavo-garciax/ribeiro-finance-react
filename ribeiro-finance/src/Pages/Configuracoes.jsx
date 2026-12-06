import { useState } from 'react'
import { useFinance } from '../contexts/useFinance'
import { MdDelete, MdAdd } from 'react-icons/md'
import './Configuracoes.css'

export default function Configuracoes() {
  const { categories, addCategory, removeCategory } = useFinance()
  const [newCategory, setNewCategory] = useState('')
  const [newColor, setNewColor] = useState('#3E5C9A')
  const [showSuccess, setShowSuccess] = useState(false)

  const handleAddCategory = (e) => {
    e.preventDefault()
    if (!newCategory.trim()) return

    addCategory({
      name: newCategory.trim(),
      color: newColor,
    })

    setNewCategory('')
    setNewColor('#3E5C9A')
    setShowSuccess(true)
    setTimeout(() => setShowSuccess(false), 2000)
  }

  return (
    <div className="cfg-page">
      <header className="page-head">
        <h1 className="page-title">Configurações</h1>
        <p className="page-lede">Categorias de gastos, dados e informações do app.</p>
      </header>

      <div className="cfg-sections">
        {/* Categorias */}
        <section className="panel cfg-section" aria-labelledby="cfg-cat">
          <div className="cfg-intro">
            <h2 id="cfg-cat" className="panel-title">Categorias</h2>
            <p className="panel-note">Usadas para classificar cada gasto.</p>
          </div>

          <div className="cfg-body">
            <ul className="cfg-cats">
              {categories.map((cat) => (
                <li key={cat.id} className="cfg-cat">
                  <span className="cfg-dot" style={{ backgroundColor: cat.color }} />
                  <span className="cfg-cat-name">{cat.name}</span>
                  <button
                    className="cfg-delete"
                    onClick={() => removeCategory(cat.id)}
                    aria-label={`Remover ${cat.name}`}
                    title="Remover categoria"
                  >
                    <MdDelete />
                  </button>
                </li>
              ))}
            </ul>

            <form className="cfg-add" onSubmit={handleAddCategory}>
              <label className="sr-only" htmlFor="cfg-new">Nome da nova categoria</label>
              <input
                id="cfg-new"
                type="text"
                placeholder="Nova categoria"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="input"
              />
              <input
                type="color"
                value={newColor}
                onChange={(e) => setNewColor(e.target.value)}
                className="cfg-color"
                aria-label="Cor da categoria"
                title="Cor da categoria"
              />
              <button type="submit" className="btn btn-primary" disabled={!newCategory.trim()}>
                <MdAdd /> Adicionar
              </button>
            </form>

            {showSuccess && (
              <p className="notice cfg-notice" role="status">Categoria adicionada.</p>
            )}
          </div>
        </section>

        {/* Dados */}
        <section className="panel cfg-section" aria-labelledby="cfg-data">
          <div className="cfg-intro">
            <h2 id="cfg-data" className="panel-title">Dados</h2>
            <p className="panel-note">Onde seus lançamentos ficam salvos.</p>
          </div>
          <div className="cfg-body">
            <p className="cfg-text">
              <strong>Banco de dados:</strong> Não configurado
            </p>
            <p className="cfg-hint">
              {/* TODO: Replace with actual database connection status */}
              Configure a conexão no arquivo <code>src/services/api.js</code>.
            </p>
          </div>
        </section>

        {/* Sobre */}
        <section className="panel cfg-section" aria-labelledby="cfg-about">
          <div className="cfg-intro">
            <h2 id="cfg-about" className="panel-title">Sobre</h2>
          </div>
          <div className="cfg-body">
            <p className="cfg-text"><strong>RibeiroFinance</strong> versão 1.0.0</p>
            <p className="cfg-hint">Controle financeiro pessoal.</p>
          </div>
        </section>
      </div>
    </div>
  )
}
