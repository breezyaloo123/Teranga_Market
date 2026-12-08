const { pool } = require('../config/postgres');
const Catalog = require('../models/Catalog');

const POSTGRES_LIST_QUERY = `
  SELECT
    s.product_id,
    COALESCE(SUM(s.quantity_on_hand), 0)::int AS total_quantity,
    COALESCE(SUM(s.quantity_reserved), 0)::int AS total_reserved,
    json_agg(
      json_build_object(
        'warehouse_id', s.warehouse_id,
        'warehouse_name', w.name,
        'quantity_on_hand', s.quantity_on_hand,
        'quantity_reserved', s.quantity_reserved
      )
      ORDER BY s.warehouse_id
    ) AS warehouses
  FROM inventory.stock s
  LEFT JOIN inventory.warehouses w ON w.warehouse_id = s.warehouse_id
  GROUP BY s.product_id
  ORDER BY s.product_id
`;

const POSTGRES_ONE_QUERY = `
  SELECT
    s.product_id,
    COALESCE(SUM(s.quantity_on_hand), 0)::int AS total_quantity,
    COALESCE(SUM(s.quantity_reserved), 0)::int AS total_reserved,
    json_agg(
      json_build_object(
        'warehouse_id', s.warehouse_id,
        'warehouse_name', w.name,
        'quantity_on_hand', s.quantity_on_hand,
        'quantity_reserved', s.quantity_reserved
      )
      ORDER BY s.warehouse_id
    ) AS warehouses
  FROM inventory.stock s
  LEFT JOIN inventory.warehouses w ON w.warehouse_id = s.warehouse_id
  WHERE s.product_id = $1
  GROUP BY s.product_id
`;

/**
 * Récupère tous les produits depuis PostgreSQL en priorité,
 * puis bascule automatiquement vers MongoDB si PostgreSQL ne répond pas.
 */
async function fetchAllProducts() {
  try {
    const { rows } = await pool.query(POSTGRES_LIST_QUERY);
    return { source: 'postgresql', products: rows };
  } catch (pgError) {
    console.warn(
      `[Fallback] PostgreSQL indisponible (${pgError.message}). Lecture depuis MongoDB...`
    );
    const products = await Catalog.find().sort({ product_id: 1 }).lean();
    return { source: 'mongodb', products };
  }
}

/**
 * Récupère un produit par product_id depuis PostgreSQL en priorité,
 * puis bascule automatiquement vers MongoDB si PostgreSQL ne répond pas.
 */
async function fetchProductById(rawProductId) {
  const numericId = Number(rawProductId);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return { invalidId: true, source: null, product: null };
  }

  try {
    const { rows } = await pool.query(POSTGRES_ONE_QUERY, [String(numericId)]);
    return { invalidId: false, source: 'postgresql', product: rows[0] || null };
  } catch (pgError) {
    console.warn(
      `[Fallback] PostgreSQL indisponible (${pgError.message}). Lecture du produit ${numericId} depuis MongoDB...`
    );
    const product = await Catalog.findOne({ product_id: numericId }).lean();
    return { invalidId: false, source: 'mongodb', product: product || null };
  }
}

module.exports = {
  fetchAllProducts,
  fetchProductById,
};
