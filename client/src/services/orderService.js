import { apiRequest } from './apiClient.js';

export function createOrder({ accessToken, items, totalCents }) {
  return apiRequest('/v1/orders', {
    method: 'POST',
    token: accessToken,
    body: JSON.stringify({
      total_cents: totalCents,
      store_id: 'STORE-01',
      channel_id: 'WEB',
      payment_type: 'credit_card',
      items: items.map((item) => ({
        product_id: item.product_id,
        quantity: item.quantity,
        unit_price_cents: item.price_cents,
      })),
    }),
  });
}
