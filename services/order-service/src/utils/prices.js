'use strict';
const { catalog } = require('../config/clients');
const { HttpError } = require('./HttpError');

// Le produit vit dans MongoDB : le lien est vérifié ici, pas par une clé étrangère SQL.
// ADAPTER la requête GraphQL au schéma réel du catalogue.
async function resolvePrices(items) {
  const prices = new Map();
  if (!catalog) { // mode dev
    for (const it of items) {
      if (it.unit_price_cents === undefined) {
        throw new HttpError(400, 'unit_price_required', 'CATALOG_URL non défini : unit_price_cents est obligatoire (mode dev)');
      }
      prices.set(it.product_id, it.unit_price_cents);
    }
    return prices;
  }
  const ids = items.map((i) => i.product_id);
  const r = await catalog.request('POST', '/graphql', {
    query: 'query($ids:[String!]!){ products(ids:$ids){ product_id price_cents } }',
    variables: { ids },
  });
  if (r.status !== 200 || r.data?.errors) throw new HttpError(502, 'catalog_error', 'Réponse invalide du catalogue');
  for (const p of r.data.data.products) prices.set(p.product_id, p.price_cents);
  const missing = ids.filter((id) => !prices.has(id));
  if (missing.length) throw new HttpError(422, 'unknown_product', 'Produit(s) absent(s) du catalogue', { product_ids: missing });
  return prices;
}

module.exports = { resolvePrices };
