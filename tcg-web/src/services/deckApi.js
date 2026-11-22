import { apiUrl } from '../config/api';

const DECKS_API_URL = apiUrl('/api/decks');

function createApiError(message, status = 0) {
  const error = new Error(message);
  error.status = status;
  return error;
}

async function requestJson(url, options = {}) {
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
  } catch {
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
        : `Error HTTP ${response.status} al comunicarse con /api/decks.`;
    throw createApiError(serverMessage, response.status);
  }

  return data;
}

export function fetchDecks() {
  return requestJson(DECKS_API_URL, { method: 'GET' });
}

export function fetchDeckById(deckId) {
  return requestJson(`${DECKS_API_URL}/${deckId}`, { method: 'GET' });
}

export function createDeck(payload) {
  return requestJson(DECKS_API_URL, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateDeck(deckId, payload) {
  return requestJson(`${DECKS_API_URL}/${deckId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function updateDeckVisibility(deckId, isPublic) {
  return requestJson(`${DECKS_API_URL}/${deckId}/visibility`, {
    method: 'PUT',
    body: JSON.stringify({ isPublic }),
  });
}

export function deleteDeck(deckId) {
  return requestJson(`${DECKS_API_URL}/${deckId}`, {
    method: 'DELETE',
  });
}
