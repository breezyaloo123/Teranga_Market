import { graphqlRequest } from './graphqlClient.js';

const PRODUCT_FIELDS = [
  'id',
  'product_id',
  'name',
  'category',
  'price_cents',
  'price_euros',
  'status',
  'updatedAt',
  'attributes {',
  '  couleur',
  '  vitesse',
  '  electrique',
  '}',
].join('\n');

const PRODUCTS_QUERY = [
  'query GetProducts($status: String) {',
  '  products(status: $status) {',
  PRODUCT_FIELDS,
  '  }',
  '}',
].join('\n');

const PRODUCT_BY_CUSTOM_ID_QUERY = [
  'query GetProductByCustomId($productId: Int!) {',
  '  productByCustomId(product_id: $productId) {',
  PRODUCT_FIELDS,
  '  }',
  '}',
].join('\n');

function normalizeProduct(product) {
  if (!product) return null;

  return {
    ...product,
    attributes: {
      couleur: product.attributes?.couleur ?? null,
      vitesse: product.attributes?.vitesse ?? null,
      electrique: product.attributes?.electrique ?? null,
    },
  };
}

export async function fetchProducts({ status = 'active', signal } = {}) {
  const data = await graphqlRequest(PRODUCTS_QUERY, {
    variables: { status },
    signal,
  });

  return (data.products ?? []).map(normalizeProduct).filter(Boolean);
}

export async function fetchProductByCustomId(productId, { signal } = {}) {
  if (!Number.isInteger(productId) || productId <= 0) {
    throw new Error('Identifiant de produit invalide.');
  }

  const data = await graphqlRequest(PRODUCT_BY_CUSTOM_ID_QUERY, {
    variables: { productId },
    signal,
  });

  return normalizeProduct(data.productByCustomId);
}

// --- Écriture du catalogue (administration) ---------------------------------
// Les mutations exigent un JWT avec le rôle admin ou catalog_manager :
// le resolver GraphQL du Product Service renvoie UNAUTHENTICATED ou FORBIDDEN sinon.

const CREATE_PRODUCT_MUTATION = [
  'mutation CreateProduct($input: ProductInput!) {',
  '  createProduct(input: $input) {',
  PRODUCT_FIELDS,
  '  }',
  '}',
].join('\n');

const UPDATE_PRODUCT_MUTATION = [
  'mutation UpdateProduct($productId: Int!, $input: ProductInput!) {',
  '  updateProduct(product_id: $productId, input: $input) {',
  PRODUCT_FIELDS,
  '  }',
  '}',
].join('\n');

export async function createProduct(input, { token }) {
  const data = await graphqlRequest(CREATE_PRODUCT_MUTATION, { variables: { input }, token });
  return normalizeProduct(data.createProduct);
}

export async function updateProduct(productId, input, { token }) {
  const data = await graphqlRequest(UPDATE_PRODUCT_MUTATION, {
    variables: { productId, input },
    token,
  });
  if (!data.updateProduct) throw new Error(`Le produit #${productId} n’existe plus dans le catalogue.`);
  return normalizeProduct(data.updateProduct);
}
