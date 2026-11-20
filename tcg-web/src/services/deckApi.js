const DECKS_API_URL = 'http://localhost:8080/api/decks';

async function requestJson(url, options = {}) {
  let response;
  try {
    response = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
      ...options,
    });
  } catch {
    throw new Error(
      'No se pudo conectar con tcg-api en http://localhost:8080. Comprueba que el servidor Spring Boot esté arrancado.'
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
    throw new Error(serverMessage);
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

export function deleteDeck(deckId) {
  return requestJson(`${DECKS_API_URL}/${deckId}`, {
    method: 'DELETE',
  });
}
