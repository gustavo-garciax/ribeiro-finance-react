import { useState } from 'react'
import { useFinance } from '../contexts/useFinance'
import { useTheme } from '../contexts/useTheme'
import { MdDelete, MdAdd } from 'react-icons/md'
import './Configuracoes.css'

const THEME_OPTIONS = [
  { value: 'light', label: 'Claro', hint: 'Fundo menta, ideal de dia' },
  { value: 'dark', label: 'Escuro', hint: 'Fundo verde-pinheiro, descansa a vista à noite' },
]

// Miniatura do app desenhada com as cores de cada tema
function ThemePreview() {
  return (
    <span className="cfg-mini" aria-hidden="true">
      <span className="cfg-mini-side">
        <span className="cfg-mini-mark" />
        <span className="cfg-mini-nav" />
        <span className="cfg-mini-nav" />
        <span className="cfg-mini-nav" />
      </span>
      <span className="cfg-mini-page">
        <span className="cfg-mini-title" />
        <span className="cfg-mini-panel">
          <span className="cfg-mini-row">
            <span className="cfg-mini-text" />
            <span className="cfg-mini-out" />
          </span>
          <span className="cfg-mini-bars">
            <span style={{ height: '45%' }} />
            <span style={{ height: '70%' }} />
            <span style={{ height: '55%' }} />
            <span className="is-now" style={{ height: '90%' }} />
          </span>
        </span>
      </span>
    </span>
  )
}

export default function Configuracoes() {
  const { categories, addCategory, removeCategory } = useFinance()
  const { theme, setTheme } = useTheme()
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
        <p className="page-lede">Aparência, categorias de gastos, dados e informações do app.</p>
      </header>

      <div className="cfg-sections">
        {/* Aparência */}
        <section className="panel cfg-section" aria-labelledby="cfg-theme">
          <div className="cfg-intro">
            <h2 id="cfg-theme" className="panel-title">Aparência</h2>
            <p className="panel-note">
              Escolha as cores do app. A escolha fica salva neste aparelho.
            </p>
          </div>

          <div className="cfg-body">
            <div className="cfg-themes" role="radiogroup" aria-labelledby="cfg-theme">
              {THEME_OPTIONS.map((opt) => {
                const selected = theme === opt.value
                return (
                  <label
                    key={opt.value}
                    className={`cfg-theme${selected ? ' is-on' : ''}`}
                    data-preview={opt.value}
                  >
                    <input
                      type="radio"
                      name="tema"
                      value={opt.value}
                      checked={selected}
                      onChange={() => setTheme(opt.value)}
                      className="sr-only"
                    />
                    <ThemePreview />
                    <span className="cfg-theme-text">
                      <span className="cfg-theme-name">
                        <span className="cfg-theme-radio" />
                        {opt.label}
                      </span>
                      <span className="cfg-theme-hint">{opt.hint}</span>
                    </span>
                  </label>
                )
              })}
            </div>
          </div>
        </section>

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
