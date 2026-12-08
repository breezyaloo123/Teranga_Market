const path = require('path');
const dotenv = require('dotenv');
const { GetObjectCommand, HeadObjectCommand, S3Client } = require('@aws-sdk/client-s3');

dotenv.config({ path: path.resolve(__dirname, '..', '..', '.env') });

const AUTH_URL = process.env.AUTH_URL || 'http://localhost:5001';
const PRODUCT_URL = process.env.PRODUCT_URL || 'http://localhost:5002';
const ORDER_URL = process.env.ORDER_URL || 'http://localhost:5003';
const DEMO_PASSWORD = process.env.DEMO_CUSTOMER_PASSWORD || 'DemoCustomer2026!';

const s3 = new S3Client({
  endpoint: process.env.RUSTFS_ENDPOINT || 'http://localhost:9000',
  region: 'us-east-1',
  credentials: {
    accessKeyId: process.env.RUSTFS_ACCESS_KEY,
    secretAccessKey: process.env.RUSTFS_SECRET_KEY,
  },
  forcePathStyle: true,
});

async function jsonRequest(url, options = {}) {
  const response = await fetch(url, options);
  const body = await response.json();
  return { response, body };
}

async function waitForObject(key) {
  for (let attempt = 1; attempt <= 20; attempt += 1) {
    try {
      await s3.send(new HeadObjectCommand({ Bucket: 'landing', Key: key }));
      return;
    } catch (error) {
      if (error.$metadata?.httpStatusCode !== 404 && error.name !== 'NotFound') throw error;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }

  throw new Error(`Objet absent après 10 secondes : landing/${key}`);
}

async function main() {
  console.log('Démonstration streaming : API → Kafka → RustFS landing\n');

  const catalog = await jsonRequest(`${PRODUCT_URL}/graphql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: 'query { products(status: "active") { product_id price_cents } }',
    }),
  });
  if (!catalog.response.ok || !catalog.body?.data?.products?.[0]) {
    throw new Error('Catalogue public indisponible ou vide.');
  }
  const product = catalog.body.data.products[0];

  const login = await jsonRequest(`${AUTH_URL}/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'customer.a@teranga.local', password: DEMO_PASSWORD }),
  });
  if (!login.response.ok || !login.body?.access_token) throw new Error('Login client impossible.');

  const orderId = `STREAM-${Date.now()}`;
  const creation = await jsonRequest(`${ORDER_URL}/v1/orders`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${login.body.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      order_id: orderId,
      total_cents: product.price_cents,
      items: [{
        product_id: product.product_id,
        quantity: 1,
        unit_price_cents: product.price_cents,
      }],
    }),
  });
  if (creation.response.status !== 201) {
    throw new Error(`Création de commande refusée : HTTP ${creation.response.status}.`);
  }
  console.log(`✓ Commande ${orderId} créée par l'API`);

  const date = new Date().toISOString().slice(0, 10);
  const [year, month, day] = date.split('-');
  const key = `orders/year=${year}/month=${month}/day=${day}/${orderId}.json`;
  await waitForObject(key);

  const storedObject = await s3.send(new GetObjectCommand({ Bucket: 'landing', Key: key }));
  const event = JSON.parse(await storedObject.Body.transformToString());

  if (event.order_id !== orderId || event.event !== 'ORDER_CREATED') {
    throw new Error('Le contenu stocké dans RustFS ne correspond pas à la commande créée.');
  }
  if (String(event.customer_id) !== String(login.body.user.id)) {
    throw new Error('Le customer_id stocké dans le lakehouse ne correspond pas au sub du JWT.');
  }

  console.log('✓ Événement ORDER_CREATED consommé depuis Kafka');
  console.log(`✓ Objet JSON vérifié : landing/${key}`);
  console.log('✓ customer_id du lakehouse identique au sub du JWT');
  console.log('\nParcours streaming validé avec succès.');
}

main().catch((error) => {
  console.error(`\nDémonstration streaming interrompue : ${error.message}`);
  process.exitCode = 1;
});
