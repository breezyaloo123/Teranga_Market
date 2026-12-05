const DEFAULT_API_URL = 'http://localhost:5000';

export const apiBaseUrl = (
  import.meta.env.VITE_API_URL?.trim() || DEFAULT_API_URL
).replace(/\/$/, '');

export class ApiRequestError extends Error {
  constructor(message, options = {}) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = options.status;
    this.payload = options.payload;
    this.cause = options.cause;
  }
}

export async function apiRequest(path, { token, headers = {}, ...options } = {}) {
  let response;

  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      ...options,
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
    });
  } catch (error) {
    // Une annulation volontaire (composant démonté, filtre changé) n'est pas une panne :
    // on la laisse remonter telle quelle pour que l'appelant l'ignore.
    if (error.name === 'AbortError') throw error;

    throw new ApiRequestError(
      'Impossible de joindre la plateforme Teranga Market. Vérifiez que les services sont démarrés.',
      { cause: error }
    );
  }

  const text = await response.text();
  let payload = null;

  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    throw new ApiRequestError('Le serveur a renvoyé une réponse illisible.', {
      status: response.status,
    });
  }

  if (!response.ok) {
    throw new ApiRequestError(
      payload?.message || `La requête a échoué avec le statut ${response.status}.`,
      { status: response.status, payload }
    );
  }

  return payload;
}
