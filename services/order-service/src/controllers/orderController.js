// Le contrôleur valide les entrées, applique les droits métier, puis appelle le modèle SQL.
const orderModel = require('../models/orderModel');
const { publishOrderEvent } = require('../services/kafkaProducer');

const STATUSES = ['pending', 'paid', 'preparing', 'payment_failed', 'delivered', 'cancelled'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ID_RE = /^[A-Za-z0-9_-]{1,80}$/;

function badRequest(res, message) {
  return res.status(400).json({ error: 'bad_request', message });
}

function isCustomer(req) {
  return req.user.roles.includes('customer');
}

function isRealDate(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validateItems(items) {
  if (!Array.isArray(items)) return 'items doit être un tableau.';

  for (const item of items) {
    if (!item || item.product_id === undefined) return 'Chaque ligne doit contenir product_id.';
    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      return 'La quantité de chaque ligne doit être un entier positif.';
    }
    if (!Number.isInteger(item.unit_price_cents) || item.unit_price_cents < 0) {
      return 'unit_price_cents doit être un entier positif ou nul.';
    }
  }

  return null;
}

async function listOrders(req, res, next) {
  try {
    const { status, from, to } = req.query;
    if (status && !STATUSES.includes(status)) {
      return badRequest(res, `status doit valoir : ${STATUSES.join(', ')}.`);
    }
    if (from && !isRealDate(from)) return badRequest(res, 'from doit être une date aaaa-mm-jj.');
    if (to && !isRealDate(to)) return badRequest(res, 'to doit être une date aaaa-mm-jj.');

    const requestedCustomerId = req.query.customer_id;
    const customerId = isCustomer(req) ? req.user.id : requestedCustomerId;
    if (customerId && !ID_RE.test(customerId)) return badRequest(res, 'customer_id invalide.');

    const limit = req.query.limit === undefined ? 50 : Number(req.query.limit);
    const offset = req.query.offset === undefined ? 0 : Number(req.query.offset);
    if (!Number.isInteger(limit) || limit < 1 || limit > 200) {
      return badRequest(res, 'limit doit être un entier entre 1 et 200.');
    }
    if (!Number.isInteger(offset) || offset < 0) {
      return badRequest(res, 'offset doit être un entier positif ou nul.');
    }

    const items = await orderModel.listOrders({ status, customerId, from, to, limit, offset });
    return res.json({ items, limit, offset });
  } catch (error) {
    return next(error);
  }
}

async function getOrder(req, res, next) {
  try {
    const { orderId } = req.params;
    if (!ID_RE.test(orderId)) return badRequest(res, 'order_id invalide.');

    const order = await orderModel.getOrderById(orderId);
    if (!order) {
      return res.status(404).json({ error: 'not_found', message: `Commande ${orderId} introuvable.` });
    }

    if (isCustomer(req) && String(order.customer_id) !== req.user.id) {
      return res.status(403).json({
        error: 'forbidden',
        message: 'Cette commande appartient à un autre client.',
      });
    }

    return res.json(order);
  } catch (error) {
    return next(error);
  }
}

async function createOrder(req, res, next) {
  try {
    const {
      total_cents: totalCents,
      store_id: storeId,
      channel_id: channelId,
      payment_type: paymentType,
      items = [],
    } = req.body;

    if (!Number.isInteger(totalCents) || totalCents < 0) {
      return badRequest(res, 'total_cents doit être un entier positif ou nul.');
    }

    const itemError = validateItems(items);
    if (itemError) return badRequest(res, itemError);

    // Un customer est toujours rattaché au sub de son JWT. Il ne peut pas usurper un customer_id du body.
    const customerId = isCustomer(req) ? req.user.id : req.body.customer_id;
    if (!customerId || !ID_RE.test(String(customerId))) {
      return badRequest(res, 'Le client de la commande est invalide.');
    }

    const orderId = req.body.order_id || `ORD-${Date.now()}`;
    if (!ID_RE.test(orderId)) return badRequest(res, 'order_id invalide.');

    const newOrder = await orderModel.createOrder({
      order_id: orderId,
      customer_id: String(customerId),
      store_id: storeId || 'STORE-01',
      channel_id: channelId || 'WEB',
      payment_type: paymentType || 'credit_card',
      total_cents: totalCents,
      items,
    });

    await publishOrderEvent('ORDER_CREATED', newOrder);

    return res.status(201).json({
      message: 'Commande enregistrée.',
      order: newOrder,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { listOrders, getOrder, createOrder };
