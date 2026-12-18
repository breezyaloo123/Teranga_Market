import { apiRequest } from './apiClient.js';

function newIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `web-${crypto.randomUUID()}`;
  }
  return `web-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createOrder({ accessToken, items, promoId, customerId = 'CUST-001' }) {
  return apiRequest('/v1/orders', {
    method: 'POST',
    token: accessToken,
    headers: {
      'Idempotency-Key': newIdempotencyKey(),
    },
    body: JSON.stringify({
      customer_id: customerId,
      store_id: 'STORE-01',
      channel_id: 'WEB',
      payment_type: 'card',
      ...(promoId ? { promo_id: promoId.trim().toUpperCase() } : {}),
      items: items.map((item) => ({
        product_id: String(item.product_id),
        quantity: item.quantity,
      })),
    }),
  });
}
