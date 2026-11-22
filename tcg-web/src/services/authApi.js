import { apiUrl } from '../config/api';

const AUTH_API_URL = apiUrl('/api/auth');

function createApiError(message, status = 0, fieldErrors = null) {
  const error = new Error(message);
  error.status = status;
  error.fieldErrors = fieldErrors;
  return error;
}

async function requestAuthJson(url, options = {}) {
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
        : `Error HTTP ${response.status} en el servicio de autenticación.`;

    throw createApiError(serverMessage, response.status, fieldErrors);
  }

  return data;
}

export function register({ username, email, password }) {
  return requestAuthJson(`${AUTH_API_URL}/register`, {
    method: 'POST',
    body: JSON.stringify({ username, email, password }),
  });
}

export function login({ identifier, password }) {
  return requestAuthJson(`${AUTH_API_URL}/login`, {
    method: 'POST',
    body: JSON.stringify({ identifier, password }),
  });
}

export function logout() {
  return requestAuthJson(`${AUTH_API_URL}/logout`, {
    method: 'POST',
  });
}

export async function fetchCurrentUser() {
  try {
    return await requestAuthJson(`${AUTH_API_URL}/me`, {
      method: 'GET',
    });
  } catch (error) {
    if (error.status === 401) {
      return null;
    }
    throw error;
  }
}
