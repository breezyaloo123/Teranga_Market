const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '..', '..', '.env') });

const connectDB = require('../config/db');
const { connectPostgres } = require('../config/postgres');
const { runProductsSync } = require('../job/productJob');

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
