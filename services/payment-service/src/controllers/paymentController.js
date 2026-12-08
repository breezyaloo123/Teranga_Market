'use strict';
const { z } = require('zod');
const payments = require('../models/paymentModel');
const { HttpError } = require('../utils/HttpError');

const MAX_CENTS = () => Number(process.env.PAYMENT_MAX_CENTS || 100000); // exemple du sujet : refus au-dessus de 1000 €

const PaymentBody = z.object({
  order_id: z.string().min(1),
  amount_cents: z.number().int().positive(),
  method: z.string().min(1),
});

async function createPayment(req, res) {
  const b = PaymentBody.parse(req.body);
  const failed = b.amount_cents > MAX_CENTS();
  const { payment, created } = await payments.createOnce({
    orderId: b.order_id,
    amountCents: b.amount_cents,
    method: b.method,
    status: failed ? 'failed' : 'captured',
    failureReason: failed ? 'amount_limit_exceeded' : null,
  });
  if (!created && Number(payment.amount_cents) !== b.amount_cents) {
    throw new HttpError(409, 'payment_mismatch', 'Un paiement existe déjà pour cette commande avec un autre montant');
  }
  // 201 créé, 200 rejoué (idempotence), 402 refusé
  const status = payment.status === 'failed' ? 402 : created ? 201 : 200;
  res.status(status).json(payment);
}

async function getPayment(req, res) {
  const payment = await payments.findByOrder(req.params.orderId);
  if (!payment) throw new HttpError(404, 'not_found', 'Paiement introuvable');
  res.json(payment);
}

module.exports = { createPayment, getPayment };
