'use strict';
const { pool } = require('../config/db');

async function listAll() {
  const { rows } = await pool.query(
    `SELECT promo_id, promo_type, start_date::text, end_date::text, discount_value::float8 AS discount_value,
            (CURRENT_DATE BETWEEN start_date AND end_date) AS is_active
     FROM promotions
     ORDER BY start_date DESC, promo_id`
  );
  return rows;
}

async function findActiveById(promoId) {
  const { rows } = await pool.query(
    `SELECT promo_id, promo_type, start_date::text, end_date::text, discount_value::float8 AS discount_value
     FROM promotions
     WHERE upper(promo_id) = upper($1)
       AND CURRENT_DATE BETWEEN start_date AND end_date
     LIMIT 1`,
    [promoId]
  );
  return rows[0] || null;
}

async function findActiveBlackFriday() {
  const { rows } = await pool.query(
    `SELECT promo_id, promo_type, start_date::text, end_date::text, discount_value::float8 AS discount_value
     FROM promotions
     WHERE upper(promo_id) LIKE 'BF%'
       AND CURRENT_DATE BETWEEN start_date AND end_date
     ORDER BY start_date DESC, promo_id DESC
     LIMIT 1`
  );
  return rows[0] || null;
}

async function upsertPromotion({ promo_id, promo_type, start_date, end_date, discount_value }) {
  const { rows } = await pool.query(
    `INSERT INTO promotions (promo_id, promo_type, start_date, end_date, discount_value)
     VALUES ($1, $2, $3::date, $4::date, $5)
     ON CONFLICT (promo_id) DO UPDATE SET
       promo_type = EXCLUDED.promo_type,
       start_date = EXCLUDED.start_date,
       end_date = EXCLUDED.end_date,
       discount_value = EXCLUDED.discount_value
     RETURNING promo_id, promo_type, start_date::text, end_date::text, discount_value::float8 AS discount_value`,
    [promo_id, promo_type, start_date, end_date, discount_value]
  );
  return rows[0];
}

async function deactivateBlackFriday(promoId = null) {
  const targetCondition = promoId ? 'upper(promo_id) = upper($1)' : "upper(promo_id) LIKE 'BF%'";
  const params = promoId ? [promoId] : [];
  await pool.query(
    `UPDATE promotions
     SET start_date = LEAST(start_date, CURRENT_DATE - 1),
         end_date = (CURRENT_DATE - 1)
     WHERE ${targetCondition}
       AND end_date >= CURRENT_DATE`,
    params
  );
}

module.exports = {
  listAll,
  findActiveById,
  findActiveBlackFriday,
  upsertPromotion,
  deactivateBlackFriday,
};
