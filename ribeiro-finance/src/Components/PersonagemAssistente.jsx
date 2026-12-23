import { useId } from 'react'

/** A foto do assistente: o Cofrinho, desenhado em SVG para ficar nítida em qualquer tamanho. */
export default function PersonagemAssistente() {
  const id = useId().replace(/\W/g, '') // os degradês precisam de um id só deles

  return (
    <svg viewBox="0 0 96 96" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={`${id}a`} cx="35%" cy="25%" r="85%">
          <stop offset="0" stopColor="#fff9e8" /><stop offset="1" stopColor="#ffd98f" />
        </radialGradient>
        <radialGradient id={`${id}b`} cx="38%" cy="22%" r="85%">
          <stop offset="0" stopColor="#8af0c6" /><stop offset="0.55" stopColor="#34d399" /><stop offset="1" stopColor="#0fa673" />
        </radialGradient>
      </defs>
      <rect width="96" height="96" fill={`url(#${id}a)`} />
      <ellipse cx="48" cy="86" rx="25" ry="4" fill="#5b3a06" opacity="0.14" />
      <circle cx="48" cy="24" r="11" fill="#e39a12" />
      <circle cx="48" cy="23.5" r="10" fill="#ffcf47" />
      <path d="M42 20c1.5-2.5 4-3.5 6-3.5" fill="none" stroke="#fff6cc" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M20 46c-4-11-2-20 2-22 5-1.5 13 4 17 10Z" fill="#0c9566" />
      <path d="M76 46c4-11 2-20-2-22-5-1.5-13 4-17 10Z" fill="#0c9566" />
      <ellipse cx="48" cy="57" rx="32" ry="27.5" fill={`url(#${id}b)`} />
      <rect x="37" y="31.5" width="22" height="4.6" rx="2.3" fill="#065f46" />
      <ellipse cx="25.5" cy="62" rx="4.5" ry="3" fill="#ff8f8f" opacity="0.6" />
      <ellipse cx="70.5" cy="62" rx="4.5" ry="3" fill="#ff8f8f" opacity="0.6" />
      <ellipse cx="32.5" cy="52" rx="3.8" ry="5" fill="#06382a" />
      <ellipse cx="63.5" cy="52" rx="3.8" ry="5" fill="#06382a" />
      <circle cx="33.9" cy="50" r="1.5" fill="#fff" />
      <circle cx="64.9" cy="50" r="1.5" fill="#fff" />
      <ellipse cx="48" cy="61" rx="12" ry="8.5" fill="#c4f9e0" />
      <ellipse cx="43.5" cy="61" rx="2" ry="3" fill="#0b7a55" />
      <ellipse cx="52.5" cy="61" rx="2" ry="3" fill="#0b7a55" />
      <path d="M42 74c2 3 10 3 12 0" fill="none" stroke="#06382a" strokeWidth="2.8" strokeLinecap="round" />
    </svg>
  )
}
