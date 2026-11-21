const COLLECTION_API_URL = 'http://localhost:8080/api/collection';

function createApiError(message, status = 0) {
  const error = new Error(message);
  error.status = status;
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
      'No se pudo conectar con tcg-api en http://localhost:8080. Comprueba que el servidor Spring Boot esté arrancado.',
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
        : `Error HTTP ${response.status} al comunicarse con /api/collection.`;
    throw createApiError(serverMessage, response.status);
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
