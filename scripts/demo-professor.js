const AUTH_URL = process.env.AUTH_URL || 'http://localhost:5001';
const PRODUCT_URL = process.env.PRODUCT_URL || 'http://localhost:5002';
const ORDER_URL = process.env.ORDER_URL || 'http://localhost:5003';
const DEMO_PASSWORD = process.env.DEMO_CUSTOMER_PASSWORD || 'DemoCustomer2026!';

function showResult(label, actual, expected) {
  const ok = actual === expected;
  console.log(`${ok ? '✓' : '✗'} ${label} : HTTP ${actual} (attendu ${expected})`);
  if (!ok) throw new Error(`${label} a retourné HTTP ${actual}.`);
}

async function request(url, options = {}) {
  const response = await fetch(url, options);
  const text = await response.text();
  let body = null;

  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }

  return { response, body };
}

async function login(email) {
  const { response, body } = await request(`${AUTH_URL}/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: DEMO_PASSWORD }),
  });
  showResult(`Login de ${email}`, response.status, 200);

  if (!body?.access_token) throw new Error('Le login ne contient pas access_token.');
  return { token: body.access_token, user: body.user };
}

async function main() {
  console.log('Démonstration API Teranga Market — données explicitement [DÉMO]\n');

  const catalog = await request(`${PRODUCT_URL}/graphql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: 'query { products(status: "active") { product_id name price_cents } }',
    }),
  });
  showResult('Catalogue public sans JWT', catalog.response.status, 200);

  const product = catalog.body?.data?.products?.[0];
  if (!product) throw new Error('Le catalogue ne contient aucun produit actif pour la démonstration.');

  const customerA = await login('customer.a@teranga.local');
  const customerB = await login('customer.b@teranga.local');
  const orderId = `DEMO-${Date.now()}`;
  const orderBody = {
    order_id: orderId,
    customer_id: 'identifiant-volontairement-ignore',
    total_cents: product.price_cents,
    items: [{
      product_id: product.product_id,
      quantity: 1,
      unit_price_cents: product.price_cents,
    }],
  };

  const withoutToken = await request(`${ORDER_URL}/v1/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(orderBody),
  });
  showResult('Création de commande sans JWT', withoutToken.response.status, 401);

  const creation = await request(`${ORDER_URL}/v1/orders`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${customerA.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(orderBody),
  });
  showResult('Création avec le JWT du client A', creation.response.status, 201);
  if (String(creation.body?.order?.customer_id) !== String(customerA.user?.id)) {
    throw new Error('La commande n’est pas rattachée au sub du client A.');
  }
  console.log('✓ customer_id du body ignoré : la commande utilise bien le sub du JWT');

  const otherCustomer = await request(`${ORDER_URL}/v1/orders/${orderId}`, {
    headers: { Authorization: `Bearer ${customerB.token}` },
  });
  showResult('Lecture par un autre client', otherCustomer.response.status, 403);

  const owner = await request(`${ORDER_URL}/v1/orders/${orderId}`, {
    headers: { Authorization: `Bearer ${customerA.token}` },
  });
  showResult('Lecture par le propriétaire', owner.response.status, 200);

  console.log('\nParcours obligatoire validé avec succès.');
}

main().catch((error) => {
  console.error(`\nDémonstration interrompue : ${error.message}`);
  process.exitCode = 1;
});
