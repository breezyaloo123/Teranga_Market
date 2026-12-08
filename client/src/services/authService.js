import { ApiRequestError, apiRequest } from './apiClient.js';

// Connexion commune aux clients et à l'équipe Market.
// Le contrôle des droits se fait ensuite par rôle (RequireAuth côté écran, middlewares côté API).
export function fetchCurrentUser(accessToken) {
  return apiRequest('/v1/auth/me', { token: accessToken });
}

export async function login(email, password) {
  const session = await apiRequest('/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });

  if (!session?.access_token) {
    throw new ApiRequestError('La réponse de connexion est incomplète.');
  }

  const user = session.user ?? (await fetchCurrentUser(session.access_token));

  return {
    accessToken: session.access_token,
    refreshToken: session.refresh_token ?? null,
    expiresIn: session.expires_in,
    user,
  };
}

export async function register(email, password) {
  const created = await apiRequest('/v1/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });

  if (!created?.access_token) {
    throw new ApiRequestError("La réponse d'inscription est incomplète.");
  }

  const user = created.user ?? {
    user_id: created.user_id,
    email: created.email,
    roles: created.roles ?? ['customer'],
  };

  return {
    accessToken: created.access_token,
    refreshToken: created.refresh_token ?? null,
    expiresIn: created.expires_in,
    user,
  };
}
