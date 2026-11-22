import { apiUrl } from '../config/api';

const PUBLIC_DECKS_API_URL = apiUrl('/api/public/decks');

function createApiError(message, status = 0) {
  const error = new Error(message);
  error.status = status;
  return error;
}

async function requestPublicJson(url, options = {}) {
  const headers = {
    Accept: 'application/json',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...options.headers,
  };

  let response;
  try {
    response = await fetch(url, {
      ...options,
      credentials: 'include',
      headers,
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw err;
    }
    throw createApiError(
      'No se pudo conectar con la API de Alysion. Comprueba que el servidor Spring Boot esté arrancado.',
      0
    );
  }

  if (response.status === 204) {
    return null;
  }

  let data;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const serverMessage =
      data && typeof data.message === 'string' && data.message.trim()
        ? data.message
        : `Error HTTP ${response.status} al comunicarse con /api/public/decks.`;
    throw createApiError(serverMessage, response.status);
  }

  return data;
}

export function fetchPublicDecks({ search = '', sort = 'recent', signal } = {}) {
  const params = new URLSearchParams();
  if (search && search.trim()) {
    params.set('search', search.trim());
  }
  if (sort) {
    params.set('sort', sort);
  }

  const queryString = params.toString();
  const url = queryString
    ? `${PUBLIC_DECKS_API_URL}?${queryString}`
    : PUBLIC_DECKS_API_URL;

  return requestPublicJson(url, { method: 'GET', signal });
}

export function fetchPublicDeckByShareCode(shareCode, { signal } = {}) {
  return requestPublicJson(
    `${PUBLIC_DECKS_API_URL}/${encodeURIComponent(shareCode)}`,
    { method: 'GET', signal }
  );
}

export function votePublicDeck(shareCode) {
  return requestPublicJson(
    `${PUBLIC_DECKS_API_URL}/${encodeURIComponent(shareCode)}/vote`,
    { method: 'PUT' }
  );
}

export function unvotePublicDeck(shareCode) {
  return requestPublicJson(
    `${PUBLIC_DECKS_API_URL}/${encodeURIComponent(shareCode)}/vote`,
    { method: 'DELETE' }
  );
}

export function clonePublicDeck(shareCode) {
  return requestPublicJson(
    `${PUBLIC_DECKS_API_URL}/${encodeURIComponent(shareCode)}/clone`,
    { method: 'POST' }
  );
}
