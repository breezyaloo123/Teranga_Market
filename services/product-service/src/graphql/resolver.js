const Product = require('../models/Catalog');
const { GraphQLError } = require('graphql');

function requireCatalogWriter(context) {
  if (!context.user) {
    throw new GraphQLError('Authentification requise.', {
      extensions: { code: 'UNAUTHENTICATED' },
    });
  }
  if (!context.user.roles.some((role) => ['admin', 'catalog_manager'].includes(role))) {
    throw new GraphQLError('Droits insuffisants.', {
      extensions: { code: 'FORBIDDEN' },
    });
  }
}

const resolvers = {
  Query: {
    // Récupérer les produits (avec filtres optionnels)
    products: async (_, { category, status }) => {
      const filter = {};
      if (category) filter.category = category;
      if (status) filter.status = status;
      return await Product.find(filter);
    },

    // Récupérer par product_id (1001)
    productByCustomId: async (_, { product_id }) => {
      return await Product.findOne({ product_id });
    },

    // Récupérer par _id ObjectId
    product: async (_, { id }) => {
      return await Product.findById(id);
    },
  },

  Product: {
    // Champ virtuel pratique pour convertir automatiquement les centimes en euros
    price_euros: (parent) => {
      return parent.price_cents ? parent.price_cents / 100 : 0;
    },
  },

  Mutation: {
    createProduct: async (_, { input }, context) => {
      requireCatalogWriter(context);
      const product = new Product(input);
      return await product.save();
    },

    updateProduct: async (_, { product_id, input }, context) => {
      requireCatalogWriter(context);
      return await Product.findOneAndUpdate(
        { product_id },
        input,
        { new: true }
      );
    },

    deleteProduct: async (_, { product_id }, context) => {
      requireCatalogWriter(context);
      const res = await Product.findOneAndDelete({ product_id });
      return !!res;
    },
  },
};

module.exports = resolvers;
