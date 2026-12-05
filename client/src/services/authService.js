import { ApiRequestError, apiRequest } from './apiClient.js';

// Connexion commune aux clients et à l'équipe Market.
// Le contrôle des droits se fait ensuite par rôle (RequireAuth côté écran, middlewares côté API).
export async function login(email, password) {
  const session = await apiRequest('/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });

  if (!session?.access_token || !session?.user) {
    throw new ApiRequestError('La réponse de connexion est incomplète.');
  }

  return {
    accessToken: session.access_token,
    expiresIn: session.expires_in,
    user: session.user,
  };
}

export function fetchCurrentUser(accessToken) {
  return apiRequest('/v1/auth/me', { token: accessToken });
}
