import { useState } from 'react'
import { useFinance } from '../contexts/useFinance'
import { MdDelete, MdAdd } from 'react-icons/md'
import './Configuracoes.css'

export default function Configuracoes() {
  const { categories, addCategory, removeCategory } = useFinance()
  const [newCategory, setNewCategory] = useState('')
  const [newColor, setNewColor] = useState('#10B981')
  const [showSuccess, setShowSuccess] = useState(false)
  const [saving, setSaving] = useState(false)
  const [removingId, setRemovingId] = useState(null)
  const [error, setError] = useState('')

  const handleAddCategory = async (e) => {
    e.preventDefault()
    const name = newCategory.trim()
    if (!name) return

    if (categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      setError(`Você já tem a categoria "${name}".`)
      return
    }

    setSaving(true)
    setError('')
    try {
      await addCategory({ name, color: newColor })
      setNewCategory('')
      setNewColor('#10B981')
      setShowSuccess(true)
      setTimeout(() => setShowSuccess(false), 2000)
    } catch (err) {
      console.error('Erro ao criar categoria:', err)
      setError(
        err?.code === '23505'
          ? `Você já tem a categoria "${name}".`
          : 'Não foi possível salvar a categoria. Tente de novo.'
      )
    } finally {
      setSaving(false)
    }
  }

  const handleRemoveCategory = async (cat) => {
    setRemovingId(cat.id)
    setError('')
    try {
      await removeCategory(cat.id)
    } catch (err) {
      console.error('Erro ao remover categoria:', err)
      setError(`Não foi possível remover "${cat.name}". Tente de novo.`)
    } finally {
      setRemovingId(null)
    }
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
            <p className="panel-note">
              Usadas para classificar cada gasto. Remover uma categoria não apaga os gastos que já usam ela.
            </p>
          </div>

          <div className="cfg-body">
            <ul className="cfg-cats">
              {categories.map((cat) => (
                <li key={cat.id} className="cfg-cat">
                  <span className="cfg-dot" style={{ backgroundColor: cat.color }} />
                  <span className="cfg-cat-name">{cat.name}</span>
                  <button
                    className="cfg-delete"
                    onClick={() => handleRemoveCategory(cat)}
                    disabled={removingId === cat.id}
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
                maxLength={40}
              />
              <input
                type="color"
                value={newColor}
                onChange={(e) => setNewColor(e.target.value)}
                className="cfg-color"
                aria-label="Cor da categoria"
                title="Cor da categoria"
              />
              <button type="submit" className="btn btn-primary" disabled={!newCategory.trim() || saving}>
                <MdAdd /> {saving ? 'Salvando…' : 'Adicionar'}
              </button>
            </form>

            {showSuccess && (
              <p className="notice cfg-notice" role="status">Categoria adicionada.</p>
            )}

            {error && (
              <p className="cfg-error" role="alert">{error}</p>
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
              <strong>Banco de dados:</strong> Supabase
            </p>
            <p className="cfg-hint">
              Gastos, metas, categorias e foto de perfil ficam salvos na sua conta e aparecem em qualquer aparelho em que você entrar.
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
