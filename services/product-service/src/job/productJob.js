const path = require('path');
const dotenv = require('dotenv');

// 1. Charger le .env (situé dans services/product-service/.env)
dotenv.config({ path: path.resolve(__dirname, '..', '..', '.env') });

const cron = require('node-cron');
const { pool, connectPostgres } = require('../config/postgres');
const connectDB = require('../config/db');
const Product = require('../models/catalog');

// Fonction qui effectue la synchronisation
async function runProductsSync() {
  const startTime = Date.now();
  console.log(`[${new Date().toISOString()}] Démarrage du batch de synchronisation Postgres -> MongoDB...`);

  try {
    // 1. Récupérer les product_id depuis PostgreSQL
    const { rows: pgProducts } = await pool.query(`
      SELECT DISTINCT product_id 
      FROM inventory.stock
      WHERE product_id IS NOT NULL
    `);

    if (pgProducts.length === 0) {
      console.log('Aucun produit trouvé dans PostgreSQL.');
      return;
    }

    console.log(`${pgProducts.length} produits trouvés dans PostgreSQL.`);

    // 2. Préparer les opérations bulkWrite pour MongoDB (Upsert)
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
              price_cents: 0,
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

    // 3. Exécution groupée dans MongoDB
    const result = await Product.bulkWrite(operations);

    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    console.log(`Batch terminé en ${duration}s :
      - Nouveaux produits importés : ${result.upsertedCount}
      - Produits déjà existants : ${result.matchedCount}
    `);
  } catch (error) {
    console.error('Erreur lors du batch Postgres -> MongoDB :', error.message);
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

module.exports = { startSyncCron, runProductsSync };
