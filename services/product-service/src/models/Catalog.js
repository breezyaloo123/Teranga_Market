const mongoose = require('mongoose');

const getFrenchDate = () =>
  new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' });

const productSchema = new mongoose.Schema(
  {
    product_id: { type: Number, required: true, unique: true },
    sku: { type: String, default: '' },
    brand: { type: String, default: '' },
    name: { type: String, required: true },
    category: { type: String, required: true },
    price_cents: { type: Number, required: true },
    image_url: { type: String, default: '' },
    status: { type: String, default: 'active' },
    attributes: {
      couleur: String,
      vitesse: Number,
      electrique: Boolean,
    },
    black_friday: {
      active: { type: Boolean, default: false },
      label: { type: String, default: '' },
      discount_pct: { type: Number, default: 0, min: 0, max: 90 },
      promo_code: { type: String, default: '' },
    },
    createdAt: { type: String, default: getFrenchDate },
    updatedAt: { type: String, default: getFrenchDate },
  },
  {
    collection: 'catalog',
  }
);

module.exports = mongoose.model('Product', productSchema);
