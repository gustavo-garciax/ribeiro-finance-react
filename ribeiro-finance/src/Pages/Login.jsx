import { useEffect, useState } from 'react';
import { MdCheckCircle, MdVisibility, MdVisibilityOff } from 'react-icons/md';
import { useAuth } from '../contexts/useAuth';
import './Login.css';

// Fotos do carrossel (ficam em public/login/).
// "position" escolhe qual parte da foto aparece quando ela é cortada para
// caber no painel: valores mais baixos mostram mais o topo (o rosto).
const SLIDES = [
  { src: '/login/foto-1.jpg', position: 'center 35%' },
  { src: '/login/foto-2.jpg', position: 'center 30%' },
  { src: '/login/foto-3.jpg', position: 'center 25%' },
  { src: '/login/foto-4.jpg', position: 'center 30%' },
  { src: '/login/foto-5.jpg', position: 'center 40%' },
];

const SLIDE_MS = 5000; // tempo de cada foto

function LoginCarousel() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  // Troca de foto sozinha. Para quando o mouse está em cima, e não roda
  // para quem pediu "reduzir movimento" no sistema.
  useEffect(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (paused || reduceMotion) return;
    const timer = setInterval(() => {
      setIndex((i) => (i + 1) % SLIDES.length);
    }, SLIDE_MS);
    return () => clearInterval(timer);
  }, [paused]);

  return (
    <div
      className="login-carousel"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="login-slides" aria-hidden="true">
        {SLIDES.map((slide, i) => (
          <img
            key={slide.src}
            src={slide.src}
            alt=""
            className={`login-slide ${i === index ? 'login-slide--on' : ''}`}
            style={{ objectPosition: slide.position }}
            decoding="async"
          />
        ))}
      </div>

      <div className="login-dots" role="group" aria-label="Fotos">
        {SLIDES.map((slide, i) => (
          <button
            key={slide.src}
            type="button"
            className={`login-dot ${i === index ? 'login-dot--on' : ''}`}
            onClick={() => setIndex(i)}
            aria-label={`Mostrar foto ${i + 1} de ${SLIDES.length}`}
            aria-current={i === index ? 'true' : undefined}
          />
        ))}
      </div>
    </div>
  );
}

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
      {/* Lado da marca: carrossel de fotos com o logo por cima */}
      <aside className="login-brand">
        <LoginCarousel />
        <div className="login-shade" aria-hidden="true" />

        <div className="login-logo">
          <span className="login-mark" aria-hidden="true">R</span>
          <span className="login-logo-name">RibeiroFinance</span>
        </div>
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
            <h1 className="login-title">{isSignup ? 'Crie sua conta' : 'Bem-vindo de volta'}</h1>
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
