const path = require('path');
const dotenv = require('dotenv');

// 1. Charger le .env (situé dans services/product-service/.env)
dotenv.config({ path: path.resolve(__dirname, '..', '..', '.env') });

const cron = require('node-cron');
const { pool, connectPostgres } = require('../config/postgres');
const connectDB = require('../config/db');
const Product = require('../models/Catalog');

const OUT_OF_STOCK_DIVISOR = 9;
const OUT_OF_STOCK_REMAINDER = 3;

function computeInitialStockQty(productId) {
  const numericId = Number(productId);
  if (!Number.isFinite(numericId) || numericId <= 0) return 0;
  if (numericId % OUT_OF_STOCK_DIVISOR === OUT_OF_STOCK_REMAINDER) return 0;
  return 10 + ((numericId * 7) % 11);
}

function pickTargetWarehouse(productId, warehouses) {
  if (!Array.isArray(warehouses) || warehouses.length === 0) return null;
  if (warehouses.length === 1) return warehouses[0].warehouse_id;
  const numericId = Math.abs(Number(productId)) || 0;
  // Répartition 1/3 sur WH-01 (capacité 2000) et 2/3 sur WH-02 (capacité 4000)
  return numericId % 3 === 0 ? warehouses[0].warehouse_id : warehouses[1].warehouse_id;
}

// Synchronisation Postgres -> MongoDB (ajoute les product_id absents du catalogue MongoDB)
async function syncPostgresToMongo() {
  const startTime = Date.now();
  console.log(`[${new Date().toISOString()}] Démarrage de la synchronisation Postgres -> MongoDB...`);

  const { rows: pgProducts } = await pool.query(`
    SELECT DISTINCT product_id
    FROM inventory.stock
    WHERE product_id IS NOT NULL
  `);

  if (pgProducts.length === 0) {
    console.log('Aucun produit trouvé dans PostgreSQL.');
    return { upserted: 0, matched: 0 };
  }

  console.log(`${pgProducts.length} produits trouvés dans PostgreSQL.`);

  const nowFrench = new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' });
  const operations = pgProducts.map((p) => {
    const productId = Number(p.product_id);
    return {
      updateOne: {
        filter: { product_id: productId },
        update: {
          $setOnInsert: {
            product_id: productId,
            name: `Produit ${productId}`,
            category: 'Non classé',
            price_cents: 2500,
            status: 'active',
            attributes: {},
            createdAt: nowFrench,
          },
          $set: {
            updatedAt: nowFrench,
          },
        },
        upsert: true,
      },
    };
  });

  const result = await Product.bulkWrite(operations);
  const duration = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log(`Batch Postgres -> MongoDB terminé en ${duration}s :
      - Nouveaux produits importés : ${result.upsertedCount}
      - Produits déjà existants : ${result.matchedCount}
    `);
  return { upserted: result.upsertedCount, matched: result.matchedCount };
}

// Synchronisation MongoDB -> Postgres (insère dans inventory.stock les product_id absents de Postgres)
async function syncMongoToPostgresStock() {
  const startTime = Date.now();
  console.log(`[${new Date().toISOString()}] Démarrage de la synchronisation MongoDB -> PostgreSQL (inventory.stock)...`);

  const { rows: warehouses } = await pool.query(`
    SELECT warehouse_id, capacity_units
    FROM inventory.warehouses
    ORDER BY warehouse_id
  `);
  if (warehouses.length === 0) {
    console.warn('Aucun entrepôt dans inventory.warehouses : synchronisation MongoDB -> Postgres ignorée.');
    return { inserted: 0, skipped: 0, outOfStock: 0 };
  }

  const { rows: existingStockRows } = await pool.query('SELECT DISTINCT product_id FROM inventory.stock');
  const existingIds = new Set(existingStockRows.map((row) => String(row.product_id)));

  const mongoProducts = await Product.find({ product_id: { $ne: null } })
    .select('product_id')
    .sort({ product_id: 1 })
    .lean();

  const missingProducts = mongoProducts.filter((doc) => !existingIds.has(String(doc.product_id)));
  if (missingProducts.length === 0) {
    console.log(`Tous les produits MongoDB (${mongoProducts.length}) existent déjà dans inventory.stock.`);
    return { inserted: 0, skipped: mongoProducts.length, outOfStock: 0 };
  }

  let inserted = 0;
  let outOfStock = 0;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const doc of missingProducts) {
      const productId = String(doc.product_id);
      const warehouseId = pickTargetWarehouse(doc.product_id, warehouses);
      const qty = computeInitialStockQty(doc.product_id);
      if (qty === 0) outOfStock += 1;

      const res = await client.query(
        `INSERT INTO inventory.stock (product_id, warehouse_id, quantity_on_hand, quantity_reserved)
         VALUES ($1, $2, $3, 0)
         ON CONFLICT (product_id, warehouse_id) DO NOTHING`,
        [productId, warehouseId, qty]
      );
      inserted += res.rowCount || 0;
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  const duration = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log(`Batch MongoDB -> Postgres terminé en ${duration}s :
      - Nouveaux stocks insérés : ${inserted} (dont ${outOfStock} en rupture à 0)
      - Produits déjà présents : ${existingIds.size}
    `);
  return { inserted, skipped: existingIds.size, outOfStock };
}

// Synchronisation bidirectionnelle complète
async function runProductsSync() {
  try {
    await syncPostgresToMongo();
    await syncMongoToPostgresStock();
  } catch (error) {
    console.error('Erreur lors du batch de synchronisation :', error.message);
  }
}

// Planification automatique à 00h00
function startSyncCron() {
  cron.schedule('0 0 * * *', () => {
    console.log('Exécution du batch de minuit...');
    runProductsSync();
  }, {
    timezone: 'Europe/Paris',
  });

  console.log('Batch planifié : exécution programmée tous les jours à 00h00.');
}

// Si le fichier est exécuté directement (node productJob.js)
if (require.main === module) {
  (async () => {
    try {
      await connectDB();
      await connectPostgres();
      await runProductsSync();
    } catch (err) {
      console.error('Erreur :', err);
    } finally {
      process.exit(0);
    }
  })();
}

module.exports = { startSyncCron, runProductsSync, syncPostgresToMongo, syncMongoToPostgresStock };
