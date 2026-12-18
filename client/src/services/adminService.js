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
  const [warehousesRes, stocksRes] = await Promise.all([
    apiRequest('/v1/warehouses', { token, signal }),
    apiRequest('/v1/stocks', { token, signal }),
  ]);
  const warehouses = Array.isArray(warehousesRes) ? warehousesRes : (warehousesRes?.items ?? []);
  const stocks = Array.isArray(stocksRes) ? stocksRes : (stocksRes?.items ?? []);
  return { warehouses, stocks };
}

export function updateProductStock({ token, productId, warehouseId, quantityOnHand }) {
  return apiRequest(`/v1/inventory/${encodeURIComponent(productId)}`, {
    method: 'PUT',
    token,
    body: JSON.stringify({
      warehouse_id: warehouseId,
      quantity_on_hand: Number(quantityOnHand),
    }),
  });
}

export async function fetchUsers({ token, signal }) {
  const data = await apiRequest('/v1/admin/users', { token, signal });
  return Array.isArray(data) ? data : (data?.items ?? []);
}

export async function fetchRoles({ token, signal }) {
  const data = await apiRequest('/v1/admin/roles', { token, signal });
  return Array.isArray(data) ? data : (data?.roles ?? []);
}

export function createAdminUser({ token, email, password, roles }) {
  return apiRequest('/v1/admin/users', {
    method: 'POST',
    token,
    body: JSON.stringify({ email, password, roles }),
  });
}

export function grantUserRole({ token, user_id, role_name }) {
  return apiRequest('/v1/admin/roles', {
    method: 'POST',
    token,
    body: JSON.stringify({ user_id, role_name }),
  });
}

export function revokeUserRole({ token, user_id, role_name }) {
  return apiRequest('/v1/admin/roles', {
    method: 'DELETE',
    token,
    body: JSON.stringify({ user_id, role_name }),
  });
}

export function fetchStreamingAnalytics({ token, signal }) {
  return apiRequest('/v1/analytics/streaming', { token, signal });
}

export function fetchActiveBlackFriday({ signal } = {}) {
  return apiRequest('/v1/promotions/active', { signal });
}

export async function fetchPromotions({ token, signal }) {
  const data = await apiRequest('/v1/promotions', { token, signal });
  return Array.isArray(data) ? data : (data?.items ?? []);
}

export function configureBlackFriday({ token, payload }) {
  return apiRequest('/v1/promotions/black-friday', {
    method: 'POST',
    token,
    body: JSON.stringify(payload),
  });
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
