import { useRef, useState } from 'react'
import { MdPerson, MdPhotoCamera } from 'react-icons/md'
import './ProfilePhoto.css'

const SIZE = 256 // px: a foto é recortada em quadrado e reduzida para caber no localStorage

// Cada usuário tem sua própria foto salva neste navegador
function storageKeyFor(userId) {
  return `ribeiro-finance:foto-perfil:${userId ?? 'anonimo'}`
}

function loadPhoto(key) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

async function resizeToSquare(file) {
  const bitmap = await createImageBitmap(file)
  const side = Math.min(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = SIZE
  canvas.height = SIZE
  canvas
    .getContext('2d')
    .drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      SIZE,
      SIZE
    )
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.85)
}

export default function ProfilePhoto({ userId, name, email }) {
  const STORAGE_KEY = storageKeyFor(userId)
  const [photo, setPhoto] = useState(() => loadPhoto(STORAGE_KEY))
  const [error, setError] = useState('')
  const inputRef = useRef(null)

  const openPicker = () => inputRef.current?.click()

  const handleChange = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = '' // permite escolher a mesma foto de novo
    if (!file) return

    if (!file.type.startsWith('image/')) {
      setError('Escolha um arquivo de imagem.')
      return
    }

    try {
      const dataUrl = await resizeToSquare(file)
      localStorage.setItem(STORAGE_KEY, dataUrl)
      setPhoto(dataUrl)
      setError('')
    } catch {
      setError('Não foi possível carregar essa foto.')
    }
  }

  const handleRemove = () => {
    localStorage.removeItem(STORAGE_KEY)
    setPhoto(null)
    setError('')
  }

  return (
    <div className="profile">
      <button
        type="button"
        className="profile__avatar"
        onClick={openPicker}
        aria-label={photo ? 'Trocar foto de perfil' : 'Adicionar foto de perfil'}
        title={photo ? 'Trocar foto' : 'Adicionar foto'}
      >
        {photo ? (
          <img src={photo} alt="" className="profile__img" />
        ) : (
          <MdPerson className="profile__placeholder" aria-hidden="true" />
        )}
        <span className="profile__badge" aria-hidden="true">
          <MdPhotoCamera />
        </span>
      </button>

      {name && (
        <div className="profile__who">
          <span className="profile__name">{name}</span>
          {email && <span className="profile__email">{email}</span>}
        </div>
      )}

      <div className="profile__actions">
        <button type="button" className="profile__action" onClick={openPicker}>
          {photo ? 'Trocar foto' : 'Adicionar foto'}
        </button>
        {photo && (
          <button
            type="button"
            className="profile__action profile__action--remove"
            onClick={handleRemove}
          >
            Remover
          </button>
        )}
      </div>

      {error && (
        <p className="profile__error" role="alert">
          {error}
        </p>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={handleChange}
        hidden
      />
    </div>
  )
}
