const { GraphQLError } = require('graphql');
const Product = require('../models/Catalog');
const { pool } = require('../config/postgres');

async function loadStockMap(productIds, context) {
  if (!context || !Array.isArray(productIds) || productIds.length === 0) return null;
  if (context._stockMap !== undefined) return context._stockMap;
  try {
    const ids = [...new Set(productIds.map((id) => String(id)))];
    const { rows } = await pool.query(
      `SELECT product_id,
              COALESCE(SUM(GREATEST(quantity_on_hand - quantity_reserved, 0)), 0)::int AS available
       FROM inventory.stock
       WHERE product_id = ANY($1)
       GROUP BY product_id`,
      [ids]
    );
    const map = new Map(rows.map((row) => [String(row.product_id), Number(row.available) || 0]));
    context._stockMap = map;
    return map;
  } catch {
    context._stockMap = null;
    return null;
  }
}

function requireCatalogWriter(user) {
  if (!user) {
    throw new GraphQLError('Authentification requise pour modifier le catalogue.', {
      extensions: { code: 'UNAUTHENTICATED' },
    });
  }
  const roles = Array.isArray(user.roles) ? user.roles : [];
  if (!roles.some((r) => r === 'admin' || r === 'catalog_manager' || r === 'service_account')) {
    throw new GraphQLError('Rôle insuffisant pour modifier le catalogue.', {
      extensions: { code: 'FORBIDDEN' },
    });
  }
}

const resolvers = {
  Query: {
    // Récupérer les produits (avec filtres optionnels)
    products: async (_, { ids, category, status }, context) => {
      const filter = {};
      if (Array.isArray(ids) && ids.length > 0) {
        const numericIds = ids.map((id) => Number(id)).filter((n) => Number.isFinite(n));
        filter.product_id = { $in: numericIds };
      }
      if (category) filter.category = category;
      if (status) filter.status = status;
      const docs = await Product.find(filter);
      await loadStockMap(docs.map((d) => d.product_id), context);
      return docs;
    },

    // Récupérer par product_id (1001)
    productByCustomId: async (_, { product_id }, context) => {
      const doc = await Product.findOne({ product_id });
      if (doc) await loadStockMap([doc.product_id], context);
      return doc;
    },

    // Récupérer par _id ObjectId
    product: async (_, { id }, context) => {
      const doc = await Product.findById(id);
      if (doc) await loadStockMap([doc.product_id], context);
      return doc;
    },
  },

  Product: {
    // Prix effectif en tenant compte d'une remise Black Friday active
    effective_price_cents: (parent) => {
      const base = Number(parent.price_cents || 0);
      const bf = parent.black_friday;
      if (bf?.active && Number(bf.discount_pct) > 0 && base > 0) {
        return Math.max(1, Math.round(base * (1 - Number(bf.discount_pct) / 100)));
      }
      return base;
    },
    // Champ virtuel pratique pour convertir automatiquement les centimes en euros
    price_euros: (parent) => {
      return parent.price_cents ? parent.price_cents / 100 : 0;
    },
    stock_available: async (parent, _args, context) => {
      const map = await loadStockMap([parent.product_id], context);
      if (!map) return null;
      return map.get(String(parent.product_id)) ?? 0;
    },
    in_stock: async (parent, _args, context) => {
      const map = await loadStockMap([parent.product_id], context);
      if (!map) return true;
      return (map.get(String(parent.product_id)) ?? 0) > 0;
    },
  },

  Mutation: {
    createProduct: async (_, { input }, context) => {
      requireCatalogWriter(context.user);
      const nowFrench = new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' });
      const product = new Product({
        ...input,
        createdAt: nowFrench,
        updatedAt: nowFrench,
      });
      return await product.save();
    },

    updateProduct: async (_, { product_id, input }, context) => {
      requireCatalogWriter(context.user);
      const nowFrench = new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' });
      return await Product.findOneAndUpdate(
        { product_id },
        { ...input, updatedAt: nowFrench },
        { new: true }
      );
    },

    deleteProduct: async (_, { product_id }, context) => {
      requireCatalogWriter(context.user);
      const res = await Product.findOneAndDelete({ product_id });
      return !!res;
    },
  },
};

module.exports = resolvers;