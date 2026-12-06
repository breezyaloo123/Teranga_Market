// Le contrôleur vérifie les paramètres reçus, appelle le modèle, et choisit la réponse HTTP.
const orderModel = require('../models/orderModel');
const { publishOrderEvent } = require('../kafka/kafkaProducer');

const STATUSES = ['pending', 'paid', 'preparing', 'payment_failed', 'delivered', 'cancelled'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function badRequest(res, message) {
  return res.status(400).json({ error: 'bad_request', message });
}

// Vérifie le format ET que la date existe (refuse par exemple 2025-02-30).
function isRealDate(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

async function listOrders(req, res, next) {
  try {
    const { status, customer_id: customerId, from, to } = req.query;
    if (status && !STATUSES.includes(status)) {
      return badRequest(res, `status doit valoir : ${STATUSES.join(', ')}.`);
    }
    if (customerId !== undefined && (!Number.isInteger(Number(customerId)) || Number(customerId) <= 0)) {
      return badRequest(res, 'customer_id invalide.');
    }
    if (from && !isRealDate(from)) return badRequest(res, 'from doit être une date aaaa-mm-jj.');
    if (to && !isRealDate(to)) return badRequest(res, 'to doit être une date aaaa-mm-jj.');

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
  } catch (err) {
    return next(err);
  }
}

async function getOrder(req, res, next) {
  try {
    const { orderId } = req.params;
    const numericId = Number(orderId);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      return badRequest(res, 'order_id invalide.');
    }
    const order = await orderModel.getOrderById(numericId);
    if (!order) {
      return res.status(404).json({ error: 'not_found', message: `Commande ${orderId} introuvable.` });
    }
    return res.json(order);
  } catch (err) {
    return next(err);
  }
}

async function createOrder(req, res, next) {
  try {
    const { customer_id, customer_name, total_cents, status, items } = req.body;
    if (total_cents === undefined) {
      return badRequest(res, 'total_cents est obligatoire.');
    }

    const userRoles = Array.isArray(req.user?.roles) ? req.user.roles : [];
    const isPrivileged = userRoles.some((r) => r === 'admin' || r === 'service_account');

    let resolvedCustomerId;
    if (customer_id !== undefined && isPrivileged) {
      resolvedCustomerId = customer_id;
    } else {
      const userId = req.user?.id || 'unknown';
      const email = req.user?.email || `user-${userId}@auth.local`;
      const defaultName = req.user?.email
        ? req.user.email.split('@')[0]
        : `Client ${userId}`;
      const name =
        typeof customer_name === 'string' && customer_name.trim()
          ? customer_name.trim()
          : defaultName;

      const { customer } = await orderModel.findOrCreateCustomer({ email, name });
      resolvedCustomerId = customer.id;
    }

    const newOrder = await orderModel.createOrder({
      customer_id: resolvedCustomerId,
      status: status || 'preparing',
      total_cents,
      items: items || [],
    });

    // Émission asynchrone de l'événement vers Kafka
    await publishOrderEvent('ORDER_CREATED', {
      ...newOrder,
      order_id: newOrder.id,
    });

    return res.status(201).json({
      message: 'Commande enregistrée et événement Kafka émis',
      order: newOrder,
    });
  } catch (err) {
    if (err.code === '23503') {
      return badRequest(
        res,
        "customer_id introuvable dans orders.customers. Créez d'abord un client via POST /api/orders/customers."
      );
    }
    return next(err);
  }
}

async function listCustomers(_req, res, next) {
  try {
    const customers = await orderModel.listCustomers();
    return res.json(customers);
  } catch (err) {
    return next(err);
  }
}

async function createCustomer(req, res, next) {
  try {
    const { name, email } = req.body;
    if (!name || !email) {
      return badRequest(res, 'name et email sont obligatoires.');
    }
    const customer = await orderModel.createCustomer({ name, email });
    return res.status(201).json(customer);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'conflict', message: 'Un client avec cet email existe déjà.' });
    }
    return next(err);
  }
}

module.exports = { listOrders, getOrder, createOrder, listCustomers, createCustomer };
