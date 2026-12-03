const path = require('path');
const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const Product = require('../src/models/Catalog');

const CONFIRMATION_FLAG = '--confirm-demo';
const DEMO_PREFIX = '[DÉMO]';

const demoProducts = [
  {
    product_id: 2140000001,
    name: '[DÉMO] Vélo électrique urbain',
    category: 'Mobilité',
    price_cents: 129900,
    status: 'active',
    attributes: { couleur: 'Vert forêt', vitesse: 25, electrique: true },
  },
  {
    product_id: 2140000002,
    name: '[DÉMO] Trottinette électrique',
    category: 'Mobilité',
    price_cents: 89900,
    status: 'active',
    attributes: { couleur: 'Noir', vitesse: 25, electrique: true },
  },
  {
    product_id: 2140000003,
    name: '[DÉMO] Casque urbain',
    category: 'Accessoires',
    price_cents: 5900,
    status: 'active',
    attributes: { couleur: 'Blanc', electrique: false },
  },
  {
    product_id: 2140000004,
    name: '[DÉMO] Lampe solaire',
    category: 'Maison',
    price_cents: 4590,
    status: 'active',
    attributes: { couleur: 'Sable', electrique: true },
  },
  {
    product_id: 2140000005,
    name: '[DÉMO] Écouteurs sans fil',
    category: 'Électronique',
    price_cents: 7990,
    status: 'active',
    attributes: { couleur: 'Bleu nuit', electrique: true },
  },
  {
    product_id: 2140000006,
    name: '[DÉMO] Prototype retiré',
    category: 'Mobilité',
    price_cents: 159900,
    status: 'inactive',
    attributes: { couleur: 'Rouge', vitesse: 45, electrique: true },
  },
];

function validateLocalMongoUri(uri) {
  let parsedUri;

  try {
    parsedUri = new URL(uri);
  } catch {
    throw new Error('MONGO_URI est invalide.');
  }

  const allowedHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
  const databaseName = parsedUri.pathname.replace(/^\/+/, '').split('/')[0];

  if (parsedUri.protocol !== 'mongodb:') {
    throw new Error('Le seed de démonstration accepte uniquement une URI MongoDB locale standard.');
  }

  if (!allowedHosts.has(parsedUri.hostname) || databaseName !== 'ecommerce') {
    throw new Error('Sécurité : le seed est limité à la base locale ecommerce. Aucune écriture distante n’est autorisée.');
  }

  return { databaseName, hostname: parsedUri.hostname };
}

async function seedDemoProducts() {
  if (!process.argv.includes(CONFIRMATION_FLAG)) {
    throw new Error(
      'Aucune donnée écrite. Relancez avec --confirm-demo pour confirmer l’insertion de produits synthétiques locaux.'
    );
  }

  if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI manque dans services/product-service/.env.');
  }

  const destination = validateLocalMongoUri(process.env.MONGO_URI);
  console.log(`Destination validée : ${destination.hostname}/${destination.databaseName}`);

  await mongoose.connect(process.env.MONGO_URI);
  await Product.init();

  const demoProductIds = demoProducts.map((product) => product.product_id);
  const existingProducts = await Product.find({ product_id: { $in: demoProductIds } })
    .select({ _id: 0, product_id: 1, name: 1 })
    .lean();
  const collisions = existingProducts.filter(
    (product) => typeof product.name !== 'string' || !product.name.startsWith(DEMO_PREFIX)
  );

  if (collisions.length > 0) {
    const conflictingIds = collisions.map((product) => product.product_id).join(', ');
    throw new Error(`Collision détectée avec des produits non démo : ${conflictingIds}. Aucune écriture effectuée.`);
  }

  const result = await Product.bulkWrite(
    demoProducts.map((product) => ({
      updateOne: {
        filter: { product_id: product.product_id },
        update: { $set: product },
        upsert: true,
      },
    })),
    { ordered: true }
  );

  const demoCount = await Product.countDocuments({
    product_id: { $in: demoProductIds },
    name: { $regex: /^\[DÉMO\]/ },
  });

  console.log(
    `Seed terminé : ${result.upsertedCount} ajouté(s), ${result.modifiedCount} modifié(s), ${demoCount} produit(s) [DÉMO] présent(s).`
  );
  console.log('Le script est idempotent : une nouvelle exécution met à jour ces mêmes identifiants sans créer de doublon.');
}

seedDemoProducts()
  .catch((error) => {
    console.error(`Erreur du seed : ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });
