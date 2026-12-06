import { useRef, useState } from 'react'
import { MdPerson, MdPhotoCamera } from 'react-icons/md'
import { uploadAvatar, removeAvatar } from '../services/avatar'
import './ProfilePhoto.css'

const SIZE = 256 // px: a foto é recortada em quadrado e reduzida (~20 KB) antes de enviar

// Recorta o centro da imagem em quadrado, reduz e devolve um JPEG (Blob)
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

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Falha ao converter a imagem'))),
      'image/jpeg',
      0.85
    )
  })
}

/**
 * Foto de perfil salva no Supabase Storage.
 * photoUrl vem do perfil do usuário (user_metadata.avatar_url), então
 * a mesma foto aparece em qualquer aparelho em que a pessoa entrar.
 */
export default function ProfilePhoto({ userId, name, email, photoUrl }) {
  const [busy, setBusy] = useState(false) // enviando ou removendo
  const [error, setError] = useState('')
  const inputRef = useRef(null)

  const photo = photoUrl || null

  const openPicker = () => {
    if (!busy) inputRef.current?.click()
  }

  const handleChange = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = '' // permite escolher a mesma foto de novo
    if (!file || !userId) return

    if (!file.type.startsWith('image/')) {
      setError('Escolha um arquivo de imagem.')
      return
    }

    setBusy(true)
    setError('')
    try {
      const blob = await resizeToSquare(file)
      await uploadAvatar(userId, blob)
      // O AuthProvider recebe o perfil atualizado e a nova foto aparece sozinha
    } catch (err) {
      console.error('Erro ao enviar foto:', err)
      setError('Não foi possível enviar essa foto. Tente de novo.')
    } finally {
      setBusy(false)
    }
  }

  const handleRemove = async () => {
    if (!userId) return
    setBusy(true)
    setError('')
    try {
      await removeAvatar(userId)
    } catch (err) {
      console.error('Erro ao remover foto:', err)
      setError('Não foi possível remover a foto. Tente de novo.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="profile">
      <button
        type="button"
        className={`profile__avatar ${busy ? 'profile__avatar--busy' : ''}`}
        onClick={openPicker}
        disabled={busy}
        aria-busy={busy}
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
        {busy ? (
          <span className="profile__status" role="status">Salvando foto…</span>
        ) : (
          <>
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
          </>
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
