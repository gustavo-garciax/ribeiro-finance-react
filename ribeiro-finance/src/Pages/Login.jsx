import { useState } from 'react';
import {
  MdCheckCircle,
  MdOutlineInsights,
  MdOutlineFlag,
  MdOutlineReceiptLong,
  MdVisibility,
  MdVisibilityOff,
} from 'react-icons/md';
import { useAuth } from '../contexts/useAuth';
import './Login.css';

const FEATURES = [
  { icon: <MdOutlineReceiptLong />, text: 'Lance cada gasto em poucos segundos' },
  { icon: <MdOutlineInsights />, text: 'Veja para onde o dinheiro está indo' },
  { icon: <MdOutlineFlag />, text: 'Crie metas e acompanhe o progresso' },
];

// Traduz os erros do Supabase Auth para mensagens claras
function getErrorMessage(err) {
  const code = err?.code ?? '';
  const message = err?.message ?? '';

  if (code === 'invalid_credentials' || message.includes('Invalid login credentials')) {
    return 'E-mail ou senha incorretos.';
  }
  if (code === 'email_not_confirmed' || message.includes('Email not confirmed')) {
    return 'Confirme seu e-mail antes de entrar. Procure o link na sua caixa de entrada (e no spam).';
  }
  if (code === 'user_already_exists' || message.includes('already registered')) {
    return 'Já existe uma conta com esse e-mail. Entre com sua senha.';
  }
  if (code === 'weak_password' || message.includes('Password should be')) {
    return 'A senha precisa ter pelo menos 6 caracteres.';
  }
  if (code === 'validation_failed' || message.includes('invalid format')) {
    return 'Esse e-mail não parece válido.';
  }
  if (code.startsWith('over_') || message.includes('rate limit')) {
    return 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.';
  }
  if (message.includes('Failed to fetch')) {
    return 'Sem conexão com o servidor. Verifique sua internet.';
  }
  return 'Algo deu errado. Tente de novo.';
}

export default function Login() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState('login'); // 'login' | 'signup'
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const isSignup = mode === 'signup';

  function switchMode(next) {
    setMode(next);
    setError('');
    setNotice('');
  }

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setNotice('');

    const email = form.email.trim();
    const name = form.name.trim();

    if (isSignup && form.password.length < 6) {
      setError('A senha precisa ter pelo menos 6 caracteres.');
      return;
    }

    setSubmitting(true);
    try {
      if (isSignup) {
        const { needsConfirmation } = await signUp({ name, email, password: form.password });
        if (needsConfirmation) {
          setMode('login');
          setForm((prev) => ({ ...prev, password: '' }));
          setNotice(`Conta criada! Enviamos um link de confirmação para ${email}. Confirme e depois entre aqui.`);
        }
        // Se não precisar confirmar, a sessão já começa e o app redireciona sozinho.
      } else {
        await signIn(email, form.password);
        // O redirecionamento acontece quando o AuthProvider recebe a sessão.
      }
    } catch (err) {
      console.error('Erro de autenticação:', err);
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  const canSubmit =
    form.email.trim() !== '' &&
    form.password !== '' &&
    (!isSignup || form.name.trim() !== '');

  return (
    <div className="login">
      {/* Lado da marca */}
      <aside className="login-brand">
        <div className="login-logo">
          <span className="login-mark" aria-hidden="true">R</span>
          <span className="login-logo-name">RibeiroFinance</span>
        </div>

        <div className="login-pitch">
          <h1 className="login-headline">
            Seu dinheiro,<br />
            <span className="login-headline-accent">anotado com clareza.</span>
          </h1>
          <ul className="login-features">
            {FEATURES.map((f) => (
              <li key={f.text} className="login-feature">
                <span className="login-feature-icon" aria-hidden="true">{f.icon}</span>
                {f.text}
              </li>
            ))}
          </ul>
        </div>

        <p className="login-foot">Controle financeiro pessoal</p>
      </aside>

      {/* Formulário */}
      <main className="login-main">
        <div className="login-card">
          <div className="login-tabs" role="group" aria-label="Escolha entre entrar ou criar conta">
            <button
              type="button"
              className={`login-tab ${!isSignup ? 'login-tab--on' : ''}`}
              aria-pressed={!isSignup}
              onClick={() => switchMode('login')}
            >
              Entrar
            </button>
            <button
              type="button"
              className={`login-tab ${isSignup ? 'login-tab--on' : ''}`}
              aria-pressed={isSignup}
              onClick={() => switchMode('signup')}
            >
              Criar conta
            </button>
          </div>

          <header className="login-head">
            <h2 className="login-title">{isSignup ? 'Crie sua conta' : 'Bem-vindo de volta'}</h2>
            <p className="login-sub">
              {isSignup
                ? 'Leva menos de um minuto. Seus gastos ficam salvos na sua conta.'
                : 'Entre para ver seus gastos e suas metas.'}
            </p>
          </header>

          {notice && (
            <div className="notice login-notice" role="status">
              <MdCheckCircle size={18} />
              <span>{notice}</span>
            </div>
          )}

          <form className="login-form" onSubmit={handleSubmit} noValidate>
            {isSignup && (
              <div className="field">
                <label className="field-label" htmlFor="name">Nome</label>
                <input
                  id="name"
                  name="name"
                  type="text"
                  className="input"
                  placeholder="Como podemos te chamar?"
                  value={form.name}
                  onChange={handleChange}
                  autoComplete="name"
                />
              </div>
            )}

            <div className="field">
              <label className="field-label" htmlFor="email">E-mail</label>
              <input
                id="email"
                name="email"
                type="email"
                className="input"
                placeholder="voce@email.com"
                value={form.email}
                onChange={handleChange}
                autoComplete="email"
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="password">Senha</label>
              <div className="login-password">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  className="input"
                  placeholder={isSignup ? 'Mínimo de 6 caracteres' : 'Sua senha'}
                  value={form.password}
                  onChange={handleChange}
                  autoComplete={isSignup ? 'new-password' : 'current-password'}
                />
                <button
                  type="button"
                  className="login-eye"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Esconder senha' : 'Mostrar senha'}
                  title={showPassword ? 'Esconder senha' : 'Mostrar senha'}
                >
                  {showPassword ? <MdVisibilityOff /> : <MdVisibility />}
                </button>
              </div>
            </div>

            {error && (
              <p className="login-error" role="alert">{error}</p>
            )}

            <button
              type="submit"
              className="btn btn-primary login-submit"
              disabled={!canSubmit || submitting}
            >
              {submitting
                ? (isSignup ? 'Criando conta…' : 'Entrando…')
                : (isSignup ? 'Criar conta' : 'Entrar')}
            </button>
          </form>

          <p className="login-switch">
            {isSignup ? 'Já tem conta?' : 'Ainda não tem conta?'}{' '}
            <button
              type="button"
              className="login-link"
              onClick={() => switchMode(isSignup ? 'login' : 'signup')}
            >
              {isSignup ? 'Entrar' : 'Criar conta'}
            </button>
          </p>
        </div>
      </main>
    </div>
  );
}
