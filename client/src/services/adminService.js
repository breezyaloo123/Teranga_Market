import { apiRequest } from './apiClient.js';

// Appels REST de l'administration. Tous passent par l'API Gateway (port 5000)
// et transmettent le JWT de l'équipe Market : c'est le serveur qui vérifie les rôles.

export const ORDER_STATUSES = ['pending', 'paid', 'preparing', 'payment_failed', 'delivered', 'cancelled'];

export async function fetchOrders({ token, signal, status, from, to, limit = 20, offset = 0 }) {
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (status) params.set('status', status);
  if (from) params.set('from', from);
  if (to) params.set('to', to);

  return apiRequest(`/v1/orders?${params}`, { token, signal });
}

export async function fetchLogistics({ token, signal }) {
  // Les deux lectures sont indépendantes : on les lance en parallèle.
  const [warehouses, stocks] = await Promise.all([
    apiRequest('/v1/warehouses', { token, signal }),
    apiRequest('/v1/stocks', { token, signal }),
  ]);
  return { warehouses: warehouses ?? [], stocks: stocks ?? [] };
}

export async function fetchPlatformHealth({ signal }) {
  try {
    return await apiRequest('/v1/platform/health', { signal });
  } catch (error) {
    // 503 = au moins un service en panne : la réponse contient quand même le détail par service,
    // c'est précisément ce qu'on veut afficher.
    if (error.status === 503 && Array.isArray(error.payload?.services)) return error.payload;
    throw error;
  }
}
