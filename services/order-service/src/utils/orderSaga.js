'use strict';
const crypto = require('crypto');
const orders = require('../models/orderModel');
const { inventory, payments } = require('../config/clients');
const { resolvePrices } = require('./prices');
const { HttpError } = require('./HttpError');

// Saga : commande -> réservation stock -> paiement -> confirmation.
// Retourne { status, body } (réponse HTTP à mémoriser pour l'idempotence).
async function processOrder(b, log) {
  const prices = await resolvePrices(b.items);
  const orderId = `ORD-${crypto.randomUUID()}`;
  const orderDate = new Date().toISOString().slice(0, 10);
  const lines = b.items.map((it, i) => ({
    id: `${orderId}-${i + 1}`, product_id: it.product_id, quantity: it.quantity, unit: prices.get(it.product_id),
  }));
  const total = lines.reduce((s, l) => s + l.quantity * l.unit, 0);

  // 1. Commande + lignes (statut pending)
  await orders.insertWithItems({ id: orderId, date: orderDate, total, ...b }, lines);

  const release = () => inventory.request('POST', `/v1/inventory/reservations/${orderId}/release`)
    .catch((e) => log.error({ orderId, err: e.message }, 'compensation : libération du stock impossible'));

  // 2. Réservation du stock
  let r;
  try {
    r = await inventory.request('POST', '/v1/inventory/reservations', {
      order_id: orderId, items: lines.map((l) => ({ product_id: l.product_id, quantity: l.quantity })),
    });
  } catch (e) {
    await orders.setStatus(orderId, orderDate, 'cancelled');
    await release(); // résultat inconnu : on libère par précaution
    throw e;
  }
  if (r.status !== 201) {
    await orders.setStatus(orderId, orderDate, 'cancelled');
    if (r.status === 409) return { status: 409, body: { order_id: orderId, status: 'cancelled', error: r.data?.error } };
    throw new HttpError(502, 'inventory_error', `Réponse inattendue du stock (${r.status})`);
  }

  // 3. Paiement
  let p;
  try {
    p = await payments.request('POST', '/v1/payments', { order_id: orderId, amount_cents: total, method: b.payment_type });
  } catch (e) {
    await release();
    await orders.setStatus(orderId, orderDate, 'cancelled');
    throw e;
  }
  if (p.status === 402) { // compensation : on rend le stock
    await release();
    await orders.setStatus(orderId, orderDate, 'payment_failed');
    return { status: 402, body: { order_id: orderId, status: 'payment_failed', reason: p.data?.failure_reason } };
  }
  if (p.status !== 200 && p.status !== 201) {
    await release();
    await orders.setStatus(orderId, orderDate, 'cancelled');
    throw new HttpError(502, 'payments_error', `Réponse inattendue du paiement (${p.status})`);
  }

  // 4. Confirmation du stock puis commande payée
  await inventory.request('POST', `/v1/inventory/reservations/${orderId}/confirm`)
    .catch((e) => log.error({ orderId, err: e.message }, 'confirmation du stock à rejouer (réconciliation)'));
  await orders.setStatus(orderId, orderDate, 'paid');
  return {
    status: 201,
    body: { order_id: orderId, order_date: orderDate, status: 'paid', total_cents: total, payment_id: p.data.payment_id },
  };
}

module.exports = { processOrder };
