import { supabase } from './supabaseClient';

const BUCKET = 'avatars';

// Cada usuário tem uma pasta com o próprio id: avatars/<id>/avatar.jpg
function avatarPath(userId) {
  return `${userId}/avatar.jpg`;
}

/**
 * Envia a foto para o Supabase Storage e guarda o link no perfil do usuário
 * (user_metadata.avatar_url), para ela aparecer em qualquer aparelho.
 */
export async function uploadAvatar(userId, blob) {
  const path = avatarPath(userId);

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(path, blob, { upsert: true, contentType: 'image/jpeg', cacheControl: '3600' });
  if (uploadError) throw uploadError;

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  // ?v= muda a cada envio, para o navegador não mostrar a foto antiga do cache
  const url = `${data.publicUrl}?v=${Date.now()}`;

  const { error: userError } = await supabase.auth.updateUser({ data: { avatar_url: url } });
  if (userError) throw userError;

  return url;
}

/** Apaga a foto do Storage e tira o link do perfil. */
export async function removeAvatar(userId) {
  const { error: removeError } = await supabase.storage.from(BUCKET).remove([avatarPath(userId)]);
  if (removeError) throw removeError;

  const { error: userError } = await supabase.auth.updateUser({ data: { avatar_url: null } });
  if (userError) throw userError;
}
