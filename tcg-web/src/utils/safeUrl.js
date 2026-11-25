const SAFE_LOCAL_IMAGE_PREFIX = '/images/cards/';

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
