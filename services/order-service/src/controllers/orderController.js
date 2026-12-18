'use strict';
const crypto = require('crypto');
const { z } = require('zod');
const orders = require('../models/orderModel');
const idem = require('../models/idempotencyModel');
const { processOrder } = require('../utils/orderSaga');
const { HttpError } = require('../utils/HttpError');

const STATUSES = ['pending', 'paid', 'preparing', 'payment_failed', 'delivered', 'cancelled'];
const DateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'format AAAA-MM-JJ');

const OrderBody = z.object({
  customer_id: z.string().min(1),
  store_id: z.string().min(1),
  channel_id: z.string().min(1),
  payment_type: z.string().min(1),
  promo_id: z.string().trim().min(1).max(40).optional(),
  items: z.array(z.object({
    product_id: z.string().min(1),
    quantity: z.number().int().positive().max(1000),
    unit_price_cents: z.number().int().nonnegative().optional(), // seulement sans catalogue (mode dev)
  })).min(1).max(100)
    .refine((a) => new Set(a.map((i) => i.product_id)).size === a.length, 'product_id en double'),
});

const ListQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
  status: z.enum(STATUSES).optional(),
  customer_id: z.string().optional(),
  store_id: z.string().optional(),
  from: DateStr.optional(),
  to: DateStr.optional(),
});

// POST /v1/orders : Idempotency-Key obligatoire
async function createOrder(req, res) {
  const key = req.get('idempotency-key');
  if (!key) throw new HttpError(400, 'idempotency_key_required', 'En-tête Idempotency-Key obligatoire');
  const body = OrderBody.parse(req.body);
  const hash = crypto.createHash('sha256').update(JSON.stringify(body)).digest('hex');

  if (!(await idem.claim(key, hash))) { // clé déjà vue
    const known = await idem.get(key);
    if (known.request_hash !== hash) {
      throw new HttpError(422, 'idempotency_key_reused', 'Cette clé a déjà servi pour une requête différente');
    }
    if (known.response_body) {
      return res.status(known.response_body.http_status).set('Idempotent-Replay', 'true').json(known.response_body.body);
    }
    throw new HttpError(409, 'request_in_progress', 'Une requête avec cette clé est en cours de traitement');
  }

  let result;
  try {
    result = await processOrder(body, req.log);
  } catch (e) {
    await idem.release(key);
    throw e;
  }
  await idem.saveResponse(key, result.status, result.body);
  return res.status(result.status).json(result.body);
}

// GET /v1/orders : filtrer par date permet l'élagage des partitions
async function listOrders(req, res) {
  const q = ListQuery.parse(req.query);
  res.json({ items: await orders.list(q), limit: q.limit, offset: q.offset });
}

// GET /v1/orders/:orderId (?order_date=AAAA-MM-JJ évite de balayer toutes les partitions)
async function getOrder(req, res) {
  const date = req.query.order_date ? DateStr.parse(req.query.order_date) : null;
  const order = await orders.findById(req.params.orderId, date);
  if (!order) throw new HttpError(404, 'not_found', 'Commande introuvable');
  res.json(order);
}

module.exports = { createOrder, listOrders, getOrder };
