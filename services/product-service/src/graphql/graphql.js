const typeDefs = `#graphql
  type Attributes {
    couleur: String
    vitesse: Int
    electrique: Boolean
  }

  type BlackFridayInfo {
    active: Boolean!
    label: String
    discount_pct: Float
    promo_code: String
  }

  type Product {
    id: ID!               
    product_id: Int!
    name: String!
    category: String!
    price_cents: Int!
    effective_price_cents: Int!
    price_euros: Float!
    image_url: String
    status: String!
    stock_available: Int
    in_stock: Boolean!
    attributes: Attributes
    black_friday: BlackFridayInfo
    createdAt: String
    updatedAt: String
  }

  input AttributesInput {
    couleur: String
    vitesse: Int
    electrique: Boolean
  }

  input BlackFridayInput {
    active: Boolean
    label: String
    discount_pct: Float
    promo_code: String
  }

  input ProductInput {
    product_id: Int!
    name: String!
    category: String!
    price_cents: Int!
    image_url: String
    status: String
    attributes: AttributesInput
    black_friday: BlackFridayInput
  }

  type Query {
    # Liste des produits avec filtres optionnels par ids, catégorie ou statut
    products(ids: [String!], category: String, status: String): [Product]!
    
    # Recherche par product_id métier (ex: 1001)
    productByCustomId(product_id: Int!): Product
    
    # Recherche par _id MongoDB
    product(id: ID!): Product
  }

  type Mutation {
    createProduct(input: ProductInput!): Product!
    updateProduct(product_id: Int!, input: ProductInput!): Product
    deleteProduct(product_id: Int!): Boolean!
  }
`;

module.exports = typeDefs;