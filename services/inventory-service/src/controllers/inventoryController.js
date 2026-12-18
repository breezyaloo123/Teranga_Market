'use strict';
const { z } = require('zod');
const stock = require('../models/stockModel');
const { HttpError } = require('../utils/HttpError');

const UpdateBody = z.object({
  warehouse_id: z.string().min(1),
  quantity_on_hand: z.number().int().nonnegative(),
});

const ReserveBody = z.object({
  order_id: z.string().min(1),
  items: z.array(z.object({
    product_id: z.string().min(1),
    quantity: z.number().int().positive(),
  })).min(1).refine((a) => new Set(a.map((i) => i.product_id)).size === a.length, 'product_id en double'),
});

// Taux de remplissage ; alerte au-dessus de 90 %
async function listWarehouses(_req, res) {
  const rows = await stock.warehousesWithUsage();
  res.json({
    items: rows.map((w) => {
      const fill = Math.round((1000 * w.units_stored) / w.capacity_units) / 10;
      return { ...w, fill_rate_pct: fill, status: fill > 90 ? 'saturation_proche' : 'normal' };
    }),
  });
}

async function getProductStock(req, res) {
  const rows = await stock.stockByProduct(req.params.productId);
  if (!rows.length) throw new HttpError(404, 'not_found', 'Produit absent du stock');
  res.json({ product_id: req.params.productId, warehouses: rows });
}

async function updateProductStock(req, res) {
  const b = UpdateBody.parse(req.body);
  res.json(await stock.upsertStock(req.params.productId, b.warehouse_id, b.quantity_on_hand));
}

async function reserve(req, res) {
  const b = ReserveBody.parse(req.body);
  res.status(201).json({ order_id: b.order_id, reservations: await stock.reserve(b.order_id, b.items) });
}

async function release(req, res) {
  res.json({ order_id: req.params.orderId, released: await stock.release(req.params.orderId) });
}

async function confirm(req, res) {
  res.json({ order_id: req.params.orderId, confirmed: await stock.confirm(req.params.orderId) });
}

module.exports = { listWarehouses, getProductStock, updateProductStock, reserve, release, confirm };
