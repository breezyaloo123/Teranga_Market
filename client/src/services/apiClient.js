const DEFAULT_API_URL = 'http://localhost:5000';

export const apiBaseUrl = (
  import.meta.env.VITE_API_URL?.trim() || DEFAULT_API_URL
).replace(/\/$/, '');

export class ApiRequestError extends Error {
  constructor(message, options = {}) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = options.status;
    this.code = options.code;
    this.payload = options.payload;
    this.cause = options.cause;
  }
}

function isRetryableRequest(path, options = {}) {
  const method = String(options.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD') return true;
  if (options.headers?.['Idempotency-Key']) return true;
  return path === '/v1/auth/login' || path === '/v1/auth/refresh';
}

export async function apiRequest(path, { token, headers = {}, ...options } = {}) {
  const canRetry = isRetryableRequest(path, { ...options, headers });
  let response;

  for (let attempt = 0; attempt < (canRetry ? 2 : 1); attempt += 1) {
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
      if (canRetry && attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 350));
        continue;
      }

      throw new ApiRequestError(
        'Impossible de joindre la plateforme Teranga Market. Vérifiez que les services sont démarrés.',
        { cause: error }
      );
    }

    if (canRetry && attempt === 0 && [502, 503, 504].includes(response.status)) {
      await new Promise((resolve) => setTimeout(resolve, 350));
      continue;
    }
    break;
  }

  const text = await response.text();
  let payload = null;

  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    if (!response.ok) {
      const fallbackMessage = [502, 503, 504].includes(response.status)
        ? `Le service est temporairement indisponible (HTTP ${response.status}). Réessayez dans quelques instants.`
        : `Le serveur a répondu avec une erreur (HTTP ${response.status}).`;
      throw new ApiRequestError(fallbackMessage, {
        status: response.status,
      });
    }
    throw new ApiRequestError('Le serveur a renvoyé une réponse illisible.', {
      status: response.status,
    });
  }

  if (!response.ok) {
    const reasonText = payload?.reason === 'amount_limit_exceeded'
      ? 'Paiement refusé : montant supérieur au plafond autorisé.'
      : payload?.reason;
    const errorMessage = payload?.error?.message
      || payload?.message
      || reasonText
      || `La requête a échoué avec le statut ${response.status}.`;
    throw new ApiRequestError(errorMessage, {
      status: response.status,
      code: payload?.error?.code || payload?.reason,
      payload,
    });
  }

  return payload;
}
