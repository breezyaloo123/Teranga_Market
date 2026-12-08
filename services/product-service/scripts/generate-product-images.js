'use strict';
const path = require('path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const connectDB = require('../src/config/db');
const Catalog = require('../src/models/Catalog');

const CATEGORY_PHOTOS = {
  'Beverages (Coffee/Malt)': '/images/products/beverages.jpg',
  'Bottled Water': '/images/products/bottled-water.jpg',
  'Breakfast Cereals': '/images/products/breakfast-cereals.jpg',
  'Confectionery': '/images/products/confectionery.jpg',
  'Culinary (Soups/Seasonings)': '/images/products/culinary.jpg',
  'Dairy & Nutrition': '/images/products/dairy-nutrition.jpg',
  'Health Science & Nutrition Add-ons': '/images/products/health-science.jpg',
  'Infant Nutrition': '/images/products/infant-nutrition.jpg',
  'Informatique': '/images/products/informatique.jpg',
  'Petcare': '/images/products/petcare.jpg',
  'Others': '/images/products/others.jpg',
  'Non classé': '/images/products/others.jpg',
};

function resolveCategoryPhoto(category) {
  return CATEGORY_PHOTOS[category] || '/images/products/others.jpg';
}

async function run() {
  await connectDB();
  const docs = await Catalog.find().sort({ product_id: 1 }).lean();
  const nowFrench = new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' });

  const operations = docs.map((doc) => ({
    updateOne: {
      filter: { _id: doc._id },
      update: {
        $set: {
          image_url: resolveCategoryPhoto(doc.category),
          updatedAt: nowFrench,
        },
      },
    },
  }));

  const res = operations.length > 0 ? await Catalog.bulkWrite(operations) : { modifiedCount: 0 };
  console.log(JSON.stringify({ total_products: docs.length, mongo_updated: res.modifiedCount }));
  await mongoose.disconnect();
}

if (require.main === module) {
  run().catch((err) => {
    console.error('Erreur mise à jour images :', err);
    process.exit(1);
  });
}

module.exports = { CATEGORY_PHOTOS, resolveCategoryPhoto };
