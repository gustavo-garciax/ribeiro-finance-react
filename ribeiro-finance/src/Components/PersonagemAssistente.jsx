import { useId } from 'react'

/** A foto do assistente: a Moedinha, desenhada em SVG para ficar nítida em qualquer tamanho. */
export default function PersonagemAssistente() {
  const id = useId().replace(/\W/g, '') // os degradês precisam de um id só deles

  return (
    <svg viewBox="0 0 96 96" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={`${id}a`} cx="35%" cy="25%" r="85%">
          <stop offset="0" stopColor="#e3fcef" /><stop offset="1" stopColor="#6ee0b0" />
        </radialGradient>
        <radialGradient id={`${id}b`} cx="38%" cy="28%" r="80%">
          <stop offset="0" stopColor="#fff0b3" /><stop offset="0.55" stopColor="#ffd252" /><stop offset="1" stopColor="#f9b41f" />
        </radialGradient>
      </defs>
      <rect width="96" height="96" fill={`url(#${id}a)`} />
      <g transform="translate(48 50) scale(1.1) translate(-48 -48)">
        <ellipse cx="48" cy="86" rx="24" ry="4" fill="#0b2e1f" opacity="0.14" />
        <path d="M48 26c0-5 .4-8 1.5-11" fill="none" stroke="#04724f" strokeWidth="3" strokeLinecap="round" />
        <path d="M49 17c-9 2-15-1.5-17-8.5 8.5-2 15.5 1 17 8.500Z" fill="#10b981" />
        <path d="M49.5 16c.5-7.5 6-11.5 14.5-11 .3 8-5.5 12.5-14.5 11Z" fill="#059669" />
        <circle cx="48" cy="54" r="30" fill="#e39a12" />
        <circle cx="48" cy="53" r="29" fill="#ffc53a" />
        <circle cx="48" cy="53" r="24.5" fill={`url(#${id}b)`} />
        <path d="M29 43c3-6.5 8-10.5 14-12" fill="none" stroke="#fffbe6" strokeWidth="3.5" strokeLinecap="round" opacity="0.85" />
        <ellipse cx="33.5" cy="60" rx="4.5" ry="3" fill="#ff8f6b" opacity="0.6" />
        <ellipse cx="62.5" cy="60" rx="4.5" ry="3" fill="#ff8f6b" opacity="0.6" />
        <ellipse cx="39" cy="52" rx="3.8" ry="5" fill="#4a2c05" />
        <ellipse cx="57" cy="52" rx="3.8" ry="5" fill="#4a2c05" />
        <circle cx="40.4" cy="50" r="1.5" fill="#fff" />
        <circle cx="58.4" cy="50" r="1.5" fill="#fff" />
        <path d="M42.5 60c1.5 3.5 9.5 3.5 11 0" fill="none" stroke="#4a2c05" strokeWidth="2.8" strokeLinecap="round" />
      </g>
    </svg>
  )
}
