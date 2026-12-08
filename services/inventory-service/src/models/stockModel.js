'use strict';
const { pool, withTx } = require('../config/db');
const { HttpError } = require('../utils/HttpError');

async function warehousesWithUsage() {
  const { rows } = await pool.query(`
    SELECT w.warehouse_id, w.name, w.city, w.state, w.capacity_units,
           COALESCE(SUM(s.quantity_on_hand), 0)::int AS units_stored
    FROM warehouses w LEFT JOIN stock s USING (warehouse_id)
    GROUP BY w.warehouse_id ORDER BY w.warehouse_id`);
  return rows;
}

async function stockByProduct(productId) {
  const { rows } = await pool.query(
    `SELECT product_id, warehouse_id, quantity_on_hand, quantity_reserved,
            quantity_on_hand - quantity_reserved AS quantity_available, updated_at
     FROM stock WHERE product_id = $1 ORDER BY warehouse_id`, [productId]);
  return rows;
}

// CHECK (quantity_reserved <= quantity_on_hand) : la base refuse de descendre sous le réservé (-> 422)
async function upsertStock(productId, warehouseId, quantityOnHand) {
  const { rows } = await pool.query(
    `INSERT INTO stock (product_id, warehouse_id, quantity_on_hand) VALUES ($1, $2, $3)
     ON CONFLICT (product_id, warehouse_id)
     DO UPDATE SET quantity_on_hand = EXCLUDED.quantity_on_hand, updated_at = now()
     RETURNING product_id, warehouse_id, quantity_on_hand, quantity_reserved, updated_at`,
    [productId, warehouseId, quantityOnHand]);
  return rows[0];
}

// Réservation idempotente (UNIQUE order_id, product_id, warehouse_id). Tout ou rien.
async function reserve(orderId, items) {
  // Ordre fixe : évite les deadlocks entre deux commandes concurrentes
  const sorted = [...items].sort((a, b) => a.product_id.localeCompare(b.product_id));
  return withTx(async (c) => {
    const out = [];
    for (const it of sorted) {
      const ex = await c.query(
        `SELECT reservation_id, product_id, warehouse_id, quantity, status
         FROM stock_reservations WHERE order_id = $1 AND product_id = $2`, [orderId, it.product_id]);
      if (ex.rowCount) { // demande rejouée : pas de seconde réservation
        if (ex.rows[0].status === 'released') {
          throw new HttpError(409, 'reservation_released', 'Réservation déjà libérée pour cette commande');
        }
        out.push(ex.rows[0]);
        continue;
      }
      const pick = await c.query(
        `SELECT warehouse_id FROM stock
         WHERE product_id = $1 AND quantity_on_hand - quantity_reserved >= $2
         ORDER BY quantity_on_hand - quantity_reserved DESC LIMIT 1 FOR UPDATE`,
        [it.product_id, it.quantity]);
      if (!pick.rowCount) {
        const avail = await c.query(
          `SELECT COALESCE(MAX(GREATEST(quantity_on_hand - quantity_reserved, 0)), 0)::int AS max_available,
                  COALESCE(SUM(GREATEST(quantity_on_hand - quantity_reserved, 0)), 0)::int AS total_available,
                  COUNT(*)::int AS warehouse_count
           FROM stock WHERE product_id = $1`,
          [it.product_id]);
        const available = avail.rows[0]?.max_available ?? 0;
        const totalAvailable = avail.rows[0]?.total_available ?? 0;
        const inStockTable = (avail.rows[0]?.warehouse_count ?? 0) > 0;
        const message = available === 0
          ? `Produit #${it.product_id} en rupture de stock (0 unité disponible pour ${it.quantity} demandée(s)).`
          : `Stock insuffisant pour le produit #${it.product_id} (${available} disponible(s) en entrepôt pour ${it.quantity} demandée(s)).`;
        throw new HttpError(409, 'insufficient_stock', message, {
          product_id: it.product_id,
          requested: it.quantity,
          available,
          total_available: totalAvailable,
          in_stock_table: inStockTable,
        });
      }
      const wh = pick.rows[0].warehouse_id;
      await c.query(
        'UPDATE stock SET quantity_reserved = quantity_reserved + $3, updated_at = now() WHERE product_id = $1 AND warehouse_id = $2',
        [it.product_id, wh, it.quantity]);
      const ins = await c.query(
        `INSERT INTO stock_reservations (order_id, product_id, warehouse_id, quantity) VALUES ($1, $2, $3, $4)
         RETURNING reservation_id, product_id, warehouse_id, quantity, status`,
        [orderId, it.product_id, wh, it.quantity]);
      out.push(ins.rows[0]);
    }
    return out;
  });
}

// Compensation de la saga. Rejouable : seules les lignes 'reserved' sont touchées.
async function release(orderId) {
  return withTx(async (c) => {
    const { rows } = await c.query(
      `SELECT reservation_id, product_id, warehouse_id, quantity FROM stock_reservations
       WHERE order_id = $1 AND status = 'reserved' ORDER BY product_id FOR UPDATE`, [orderId]);
    for (const r of rows) {
      await c.query(
        'UPDATE stock SET quantity_reserved = quantity_reserved - $3, updated_at = now() WHERE product_id = $1 AND warehouse_id = $2',
        [r.product_id, r.warehouse_id, r.quantity]);
      await c.query("UPDATE stock_reservations SET status = 'released' WHERE reservation_id = $1", [r.reservation_id]);
    }
    return rows.length;
  });
}

// Après paiement : le stock réservé sort réellement.
async function confirm(orderId) {
  return withTx(async (c) => {
    const { rows } = await c.query(
      `SELECT reservation_id, product_id, warehouse_id, quantity FROM stock_reservations
       WHERE order_id = $1 AND status = 'reserved' ORDER BY product_id FOR UPDATE`, [orderId]);
    for (const r of rows) {
      await c.query(
        `UPDATE stock SET quantity_on_hand = quantity_on_hand - $3,
                          quantity_reserved = quantity_reserved - $3, updated_at = now()
         WHERE product_id = $1 AND warehouse_id = $2`,
        [r.product_id, r.warehouse_id, r.quantity]);
      await c.query("UPDATE stock_reservations SET status = 'confirmed' WHERE reservation_id = $1", [r.reservation_id]);
    }
    return rows.length;
  });
}

module.exports = { warehousesWithUsage, stockByProduct, upsertStock, reserve, release, confirm };
