'use strict';
const crypto = require('crypto');
const orders = require('../models/orderModel');
const promos = require('../models/promotionModel');
const { inventory, payments } = require('../config/clients');
const { resolveCatalogItems } = require('./prices');
const { applyPromotionToLines } = require('./discounts');
const { publishOrderEvent } = require('../kafka/kafkaProducer');
const { HttpError } = require('./HttpError');

function formatInventoryConflictError(rawError, names) {
  const err = rawError ? { ...rawError } : { code: 'inventory_conflict', message: 'Stock insuffisant pour traiter cette commande.' };
  if (err.code !== 'insufficient_stock') return err;

  const pid = String(err.details?.product_id || '');
  const productName = names.get(pid) || err.details?.product_name || null;
  const label = productName ? `« ${productName} »` : `le produit #${pid}`;
  const available = err.details?.available;
  const requested = err.details?.requested;

  let message;
  if (available === 0) {
    message = `Article indisponible : ${label} est actuellement en rupture de stock (0 unité disponible). Retirez-le de votre panier pour finaliser votre commande.`;
  } else if (typeof available === 'number' && typeof requested === 'number') {
    message = `Stock insuffisant pour ${label} : vous demandez ${requested} unité(s), mais seulement ${available} disponible(s) en entrepôt. Réduisez la quantité dans votre panier.`;
  } else {
    message = `Stock insuffisant pour ${label}.`;
  }

  return {
    ...err,
    message,
    details: { ...err.details, ...(productName ? { product_name: productName } : {}) },
  };
}

// Saga : commande -> promo/remise -> réservation stock -> paiement -> confirmation.
// Retourne { status, body } (réponse HTTP à mémoriser pour l'idempotence).
async function processOrder(b, log) {
  const { prices, names } = await resolveCatalogItems(b.items);
  let promo = null;
  if (b.promo_id) {
    promo = await promos.findActiveById(b.promo_id);
    if (!promo) {
      throw new HttpError(422, 'invalid_promo', `Code promotionnel invalide ou expiré (${b.promo_id})`);
    }
  } else {
    promo = await promos.findActiveBlackFriday();
  }

  const orderId = `ORD-${crypto.randomUUID()}`;
  const orderDate = new Date().toLocaleDateString('en-CA');
  const rawLines = b.items.map((it, i) => ({
    id: `${orderId}-${i + 1}`, product_id: it.product_id, quantity: it.quantity, unit: prices.get(it.product_id),
  }));
  const { lines, grossTotal, discountTotal, netTotal: total } = applyPromotionToLines(rawLines, promo);

  // 1. Commande + lignes (statut pending)
  await orders.insertWithItems({ id: orderId, date: orderDate, total, discount: discountTotal, ...b }, lines);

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
    if (r.status === 409) {
      return { status: 409, body: { order_id: orderId, status: 'cancelled', error: formatInventoryConflictError(r.data?.error, names) } };
    }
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
  // Événement Kafka asynchrone borné : si le broker est lent ou arrêté, on ne bloque pas la confirmation client
  const publishPromise = publishOrderEvent('ORDER_CREATED', {
    order_id: orderId,
    customer_id: b.customer_id,
    store_id: b.store_id,
    channel_id: b.channel_id,
    payment_type: b.payment_type,
    status: 'paid',
    total_cents: total,
    discount_cents: discountTotal,
    items: lines.map((l) => ({
      order_item_id: l.id,
      product_id: l.product_id,
      quantity: l.quantity,
      unit_price_cents: l.unit,
      item_discount_cents: l.discount,
    })),
  }).catch((e) => log.warn({ orderId, err: e.message }, 'publication Kafka ORDER_CREATED échouée'));

  let kafkaWaitTimer;
  await Promise.race([
    publishPromise,
    new Promise((resolve) => {
      kafkaWaitTimer = setTimeout(resolve, 250);
      kafkaWaitTimer.unref?.();
    }),
  ]);
  clearTimeout(kafkaWaitTimer);
  return {
    status: 201,
    body: {
      order_id: orderId,
      order_date: orderDate,
      status: 'paid',
      gross_total_cents: grossTotal,
      discount_cents: discountTotal,
      total_cents: total,
      promo_id: promo?.promo_id || null,
      payment_id: p.data.payment_id,
    },
  };
}

module.exports = { processOrder };
