const crypto = require('crypto');
const {
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
} = require('@aws-sdk/client-s3');
const { createRustfsClient } = require('./s3Client');

const s3 = createRustfsClient();

async function listObjects(bucket, prefix) {
  const objects = [];
  let continuationToken;

  do {
    const page = await s3.send(new ListObjectsV2Command({
      Bucket: bucket,
      Prefix: prefix,
      ContinuationToken: continuationToken,
    }));
    objects.push(...(page.Contents || []));
    continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (continuationToken);

  return objects;
}

async function readJson(bucket, key) {
  const object = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  return JSON.parse(await object.Body.transformToString());
}

function resolvePiiSalt() {
  if (process.env.LAKEHOUSE_PII_SALT) return process.env.LAKEHOUSE_PII_SALT;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('LAKEHOUSE_PII_SALT requis en production pour pseudonymiser les données clients.');
  }
  return 'teranga-dev-pii-salt';
}

function pseudonymizeCustomerId(customerId) {
  const hash = crypto
    .createHmac('sha256', resolvePiiSalt())
    .update(String(customerId))
    .digest('hex')
    .slice(0, 16);
  return `anon_${hash}`;
}

async function writeJson(bucket, key, value) {
  const params = {
    Bucket: bucket,
    Key: key,
    Body: JSON.stringify(value, null, 2),
    ContentType: 'application/json',
  };
  if (process.env.RUSTFS_SSE_ENABLED === 'true') {
    params.ServerSideEncryption = 'AES256';
  }
  await s3.send(new PutObjectCommand(params));
}

function validateOrderEvent(event) {
  const errors = [];

  if (event?.event !== 'ORDER_CREATED') errors.push('event doit valoir ORDER_CREATED');
  if (!event?.order_id) errors.push('order_id manquant');
  if (!event?.customer_id) errors.push('customer_id manquant');
  if (!Number.isInteger(event?.total_cents) || event.total_cents < 0) {
    errors.push('total_cents invalide');
  }
  if (!Array.isArray(event?.items)) errors.push('items doit être un tableau');

  const timestamp = new Date(event?.timestamp);
  if (Number.isNaN(timestamp.getTime())) errors.push('timestamp invalide');

  for (const [index, item] of (event?.items || []).entries()) {
    const unitPrice = item.unit_price_cents ?? item.unit;
    if (item.product_id === undefined) errors.push(`items[${index}].product_id manquant`);
    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      errors.push(`items[${index}].quantity invalide`);
    }
    if (!Number.isInteger(unitPrice) || unitPrice < 0) {
      errors.push(`items[${index}].unit_price_cents invalide`);
    }
  }

  return errors;
}

function normalizeOrder(event) {
  return {
    event: 'ORDER_CREATED',
    order_id: String(event.order_id),
    customer_id: pseudonymizeCustomerId(event.customer_id),
    store_id: event.store_id ? String(event.store_id) : null,
    channel_id: event.channel_id ? String(event.channel_id) : null,
    payment_type: event.payment_type ? String(event.payment_type) : null,
    status: event.status ? String(event.status) : 'preparing',
    total_cents: Number(event.total_cents),
    discount_cents: Number(event.discount_cents || 0),
    item_count: event.items.reduce((total, item) => total + item.quantity, 0),
    items: event.items.map((item) => {
      const orderItemId = item.order_item_id ?? item.id;
      const unitPrice = item.unit_price_cents ?? item.unit;
      const itemDiscount = item.item_discount_cents ?? item.discount ?? 0;
      return {
        order_item_id: orderItemId ? String(orderItemId) : null,
        product_id: String(item.product_id),
        quantity: Number(item.quantity),
        unit_price_cents: Number(unitPrice),
        item_discount_cents: Number(itemDiscount),
      };
    }),
    event_timestamp: new Date(event.timestamp).toISOString(),
  };
}

function dateParts(isoTimestamp) {
  const date = isoTimestamp.slice(0, 10);
  const [year, month, day] = date.split('-');
  return { date, year, month, day };
}

async function promote({ quiet = false } = {}) {
  const landingObjects = await listObjects('landing', 'orders/');
  if (landingObjects.length === 0) {
    if (!quiet) console.log('Aucun événement dans landing/orders : aucune promotion effectuée.');
    return { landingCount: 0, silverCount: 0, rejectedCount: 0, goldDays: 0 };
  }

  const dailyOrders = new Map();
  let rejectedCount = 0;

  for (const source of landingObjects) {
    const event = await readJson('landing', source.Key);
    const errors = validateOrderEvent(event);
    const bronzeRecord = {
      metadata: {
        source_bucket: 'landing',
        source_key: source.Key,
        promoted_at: new Date().toISOString(),
        valid: errors.length === 0,
        validation_errors: errors,
      },
      payload: event,
    };
    await writeJson('bronze', source.Key, bronzeRecord);

    if (errors.length > 0) {
      rejectedCount += 1;
      continue;
    }

    const silverOrder = normalizeOrder(event);
    await writeJson('silver', source.Key, silverOrder);

    const { date } = dateParts(silverOrder.event_timestamp);
    const orders = dailyOrders.get(date) || [];
    orders.push(silverOrder);
    dailyOrders.set(date, orders);
  }

  for (const [date, orders] of dailyOrders.entries()) {
    const { year, month, day } = dateParts(`${date}T00:00:00.000Z`);
    const uniqueCustomers = new Set(orders.map((order) => order.customer_id));
    const summary = {
      date,
      order_count: orders.length,
      unique_customer_count: uniqueCustomers.size,
      item_count: orders.reduce((total, order) => total + order.item_count, 0),
      gross_total_cents: orders.reduce((total, order) => total + order.total_cents, 0),
      discount_total_cents: orders.reduce((total, order) => total + order.discount_cents, 0),
      status_counts: orders.reduce((counts, order) => ({
        ...counts,
        [order.status]: (counts[order.status] || 0) + 1,
      }), {}),
      rebuilt_at: new Date().toISOString(),
      source: 'silver/orders',
    };
    const key = `orders/daily/year=${year}/month=${month}/day=${day}/summary.json`;
    await writeJson('gold', key, summary);
  }

  if (!quiet) {
    console.log(`Landing lu     : ${landingObjects.length} événement(s)`);
    console.log(`Silver produit : ${landingObjects.length - rejectedCount} commande(s)`);
    console.log(`Rejets bronze  : ${rejectedCount}`);
    console.log(`Gold produit   : ${dailyOrders.size} agrégat(s) journalier(s)`);
  }

  return {
    landingCount: landingObjects.length,
    silverCount: landingObjects.length - rejectedCount,
    rejectedCount,
    goldDays: dailyOrders.size,
  };
}

if (require.main === module) {
  promote().catch((error) => {
    console.error('Promotion lakehouse interrompue :', error.message);
    process.exitCode = 1;
  });
}

module.exports = { promote };
