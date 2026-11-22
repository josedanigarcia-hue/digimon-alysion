import { apiUrl } from '../config/api';

const COLLECTION_API_URL = apiUrl('/api/collection');

function createApiError(message, status = 0, fieldErrors = null) {
  const error = new Error(message);
  error.status = status;
  error.fieldErrors = fieldErrors;
  return error;
}

async function requestCollectionJson(url, options = {}) {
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
    const fieldErrors =
      data && data.errors && typeof data.errors === 'object' ? data.errors : null;
    const serverMessage =
      data && typeof data.message === 'string' && data.message.trim()
        ? data.message
        : `Error HTTP ${response.status} al comunicarse con /api/collection.`;
    throw createApiError(serverMessage, response.status, fieldErrors);
  }

  return data;
}

export function fetchCollection() {
  return requestCollectionJson(COLLECTION_API_URL, { method: 'GET' });
}

export function updateCardQuantity(cardId, quantity) {
  return requestCollectionJson(`${COLLECTION_API_URL}/${cardId}`, {
    method: 'PUT',
    body: JSON.stringify({ quantity }),
  });
}

export function removeCardFromCollection(cardId) {
  return requestCollectionJson(`${COLLECTION_API_URL}/${cardId}`, {
    method: 'DELETE',
  });
}

export function importCollection(mode, items) {
  return requestCollectionJson(`${COLLECTION_API_URL}/import`, {
    method: 'POST',
    body: JSON.stringify({ mode, items }),
  });
}
