const Catalog = require('../models/Catalog');
const {
  fetchAllProducts,
  fetchProductById,
} = require('../services/productFallbackService');

const listProducts = async (_req, res) => {
  try {
    const { source, products } = await fetchAllProducts();
    res.set('X-Data-Source', source);
    return res.json(products);
  } catch (error) {
    console.error('Erreur lors de la récupération des produits (PostgreSQL et MongoDB) :', error);
    return res.status(503).json({
      message: 'Bases de données indisponibles lors de la récupération des produits',
    });
  }
};

const readProduct = async (req, res) => {
  try {
    const { invalidId, source, product } = await fetchProductById(req.params.productId);
    if (invalidId) {
      return res.status(400).json({ message: 'productId doit être un entier positif.' });
    }
    if (!product) {
      return res.status(404).json({ message: 'Produit non trouvé' });
    }
    res.set('X-Data-Source', source);
    return res.json(product);
  } catch (error) {
    console.error('Erreur lors de la récupération du produit (PostgreSQL et MongoDB) :', error);
    return res.status(503).json({
      message: 'Bases de données indisponibles lors de la récupération du produit',
    });
  }
};

const addProduct = async (req, res) => {
  try {
    const product = await Catalog.create(req.body);
    return res.status(201).json(product);
  } catch (error) {
    console.error('Erreur lors de la création du produit :', error);
    return res.status(500).json({ message: 'Erreur lors de la création du produit' });
  }
};

const updateProduct = async (req, res) => {
  try {
    const product = await Catalog.findOneAndUpdate(
      { product_id: req.params.productId },
      req.body,
      { new: true }
    );
    if (!product) {
      return res.status(404).json({ message: 'Produit non trouvé' });
    }
    return res.json(product);
  } catch (error) {
    console.error('Erreur lors de la mise à jour du produit :', error);
    return res.status(500).json({ message: 'Erreur lors de la mise à jour du produit' });
  }
};

const deleteProduct = async (req, res) => {
  try {
    const product = await Catalog.findOneAndDelete({ product_id: req.params.productId });
    if (!product) {
      return res.status(404).json({ message: 'Produit non trouvé' });
    }
    return res.json({ message: 'Produit supprimé avec succès' });
  } catch (error) {
    console.error('Erreur lors de la suppression du produit :', error);
    return res.status(500).json({ message: 'Erreur lors de la suppression du produit' });
  }
};

const syncBlackFriday = async (req, res) => {
  try {
    const active = Boolean(req.body?.active);
    const discountPct = active ? Math.min(90, Math.max(0, Number(req.body?.discount_pct ?? 0))) : 0;
    const label = active ? String(req.body?.label || `Black Friday -${discountPct}%`) : '';
    const promoCode = active ? String(req.body?.promo_code || 'BF2026').toUpperCase() : '';
    const productIds = Array.isArray(req.body?.product_ids) && req.body.product_ids.length > 0
      ? req.body.product_ids.map(Number).filter(Number.isFinite)
      : null;

    const filter = productIds ? { product_id: { $in: productIds } } : { status: 'active' };
    const nowFrench = new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' });
    const result = await Catalog.updateMany(filter, {
      $set: {
        black_friday: {
          active,
          label,
          discount_pct: discountPct,
          promo_code: promoCode,
        },
        updatedAt: nowFrench,
      },
    });

    return res.json({
      active,
      discount_pct: discountPct,
      label,
      promo_code: promoCode,
      matched_count: result.matchedCount,
      modified_count: result.modifiedCount,
    });
  } catch (error) {
    console.error('Erreur lors de la synchronisation Black Friday :', error);
    return res.status(500).json({ message: 'Erreur lors de la mise à jour Black Friday dans MongoDB' });
  }
};

module.exports = {
  listProducts,
  readProduct,
  addProduct,
  updateProduct,
  deleteProduct,
  syncBlackFriday,
};
