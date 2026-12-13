const SAFE_LOCAL_IMAGE_PREFIX = '/images/cards/';
const SAFE_LOCAL_THUMB_PREFIX = '/images/cards/thumbs/';

/**
 * Valida que una URL de imagen de carta sea segura antes de pasarla a <img src>.
 * Solo permite rutas locales '/images/cards/...' (sin traversal) o URLs 'https://...' válidas.
 * Devuelve null si está vacía o usa un esquema no permitido (javascript:, data:, http:, etc.).
 */
export function getSafeImageUrl(rawUrl) {
  if (typeof rawUrl !== 'string') {
    return null;
  }

  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }

  if (trimmed.startsWith(SAFE_LOCAL_IMAGE_PREFIX)) {
    if (trimmed.includes('..') || trimmed.includes('\\')) {
      return null;
    }
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch {
    return null;
  }

  return null;
}

/**
 * Convierte una ruta local '/images/cards/<SET>/<FILE>.webp' en su miniatura
 * '/images/cards/thumbs/<SET>/<FILE>.webp'. Si no coincide (ej. URL externa https://
 * o ya apunta a thumbs/), devuelve la URL segura original sin modificarla.
 */
export function getCardThumbUrl(rawUrl) {
  const safeUrl = getSafeImageUrl(rawUrl);
  if (!safeUrl) {
    return null;
  }

  if (safeUrl.startsWith(SAFE_LOCAL_THUMB_PREFIX)) {
    return safeUrl;
  }

  if (safeUrl.startsWith(SAFE_LOCAL_IMAGE_PREFIX)) {
    const relativePart = safeUrl.slice(SAFE_LOCAL_IMAGE_PREFIX.length);
    return `${SAFE_LOCAL_THUMB_PREFIX}${relativePart}`;
  }

  return safeUrl;
}

/**
 * Valida enlaces externos (ej. VITE_KOFI_URL) exigiendo estrictamente protocolo https:.
 * Devuelve null si no está definida o no es una URL https válida.
 */
export function getSafeExternalHttpsUrl(rawUrl) {
  if (typeof rawUrl !== 'string') {
    return null;
  }

  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch {
    return null;
  }

  return null;
}
