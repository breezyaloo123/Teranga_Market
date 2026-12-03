const paymentModel = require('../models/payment');

const STATUSES = ['authorized', 'captured', 'failed', 'refunded'];

function validateStatus(status, failureReason) {
  if (!STATUSES.includes(status)) return 'Statut de paiement invalide.';
  if (status === 'failed' && !failureReason) return 'failure_reason est requis pour un paiement échoué.';
  return null;
}

async function list(req, res, next) {
  try {
    const isCustomerOnly = req.user.roles.includes('customer')
      && !req.user.roles.some((role) => ['admin', 'analyst', 'service_account'].includes(role));
    const payments = await paymentModel.listPayments({
      customerId: isCustomerOnly ? req.user.id : null,
    });
    return res.json(payments);
  } catch (error) {
    return next(error);
  }
}

async function getOne(req, res, next) {
  try {
    const payment = await paymentModel.getPayment(req.params.paymentId);
    if (!payment) return res.status(404).json({ error: 'not_found', message: 'Paiement introuvable.' });
    const privileged = req.user.roles.some((role) => ['admin', 'analyst', 'service_account'].includes(role));
    if (!privileged && payment.customer_id !== req.user.id) {
      return res.status(403).json({ error: 'forbidden', message: 'Ce paiement appartient à un autre client.' });
    }
    return res.json(payment);
  } catch (error) {
    return next(error);
  }
}

async function create(req, res, next) {
  try {
    const orderId = String(req.body.order_id || '').trim();
    const method = String(req.body.method || '').trim();
    const status = String(req.body.status || '').trim();
    const failureReason = req.body.failure_reason
      ? String(req.body.failure_reason).trim()
      : null;
    if (!orderId || !method) {
      return res.status(400).json({ error: 'bad_request', message: 'order_id et method sont requis.' });
    }
    const validationError = validateStatus(status, failureReason);
    if (validationError) return res.status(400).json({ error: 'bad_request', message: validationError });
    const payment = await paymentModel.createPayment({
      orderId,
      method,
      status,
      failureReason: status === 'failed' ? failureReason : null,
    });
    return res.status(201).json(payment);
  } catch (error) {
    return next(error);
  }
}

async function updateStatus(req, res, next) {
  try {
    const status = String(req.body.status || '').trim();
    const failureReason = req.body.failure_reason
      ? String(req.body.failure_reason).trim()
      : null;
    const validationError = validateStatus(status, failureReason);
    if (validationError) return res.status(400).json({ error: 'bad_request', message: validationError });
    const payment = await paymentModel.updatePaymentStatus(
      req.params.paymentId,
      status,
      status === 'failed' ? failureReason : null
    );
    if (!payment) return res.status(404).json({ error: 'not_found', message: 'Paiement introuvable.' });
    return res.json(payment);
  } catch (error) {
    return next(error);
  }
}

module.exports = { list, getOne, create, updateStatus };
