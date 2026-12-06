const mongoose = require('mongoose');

const getFrenchDate = () =>
  new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' });

const productSchema = new mongoose.Schema(
  {
    product_id: { type: Number, required: true, unique: true },
    name: { type: String, required: true },
    category: { type: String, required: true },
    price_cents: { type: Number, required: true },
    status: { type: String, default: 'active' },
    attributes: {
      couleur: String,
      vitesse: Number,
      electrique: Boolean,
    },
    createdAt: { type: String, default: getFrenchDate },
    updatedAt: { type: String, default: getFrenchDate },
  },
  {
    collection: 'catalog',
  }
);

module.exports = mongoose.model('Product', productSchema);
