const path = require('path');
const dotenv = require('dotenv');
const {
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} = require('@aws-sdk/client-s3');

dotenv.config({ path: path.resolve(__dirname, '..', '..', '.env') });

const s3 = new S3Client({
  endpoint: process.env.RUSTFS_ENDPOINT || 'http://localhost:9000',
  region: 'us-east-1',
  credentials: {
    accessKeyId: process.env.RUSTFS_ACCESS_KEY,
    secretAccessKey: process.env.RUSTFS_SECRET_KEY,
  },
  forcePathStyle: true,
});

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

async function writeJson(bucket, key, value) {
  await s3.send(new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    Body: JSON.stringify(value, null, 2),
    ContentType: 'application/json',
  }));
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
    if (item.product_id === undefined) errors.push(`items[${index}].product_id manquant`);
    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      errors.push(`items[${index}].quantity invalide`);
    }
    if (!Number.isInteger(item.unit_price_cents) || item.unit_price_cents < 0) {
      errors.push(`items[${index}].unit_price_cents invalide`);
    }
  }

  return errors;
}

function normalizeOrder(event) {
  return {
    event: 'ORDER_CREATED',
    order_id: String(event.order_id),
    customer_id: String(event.customer_id),
    store_id: event.store_id ? String(event.store_id) : null,
    channel_id: event.channel_id ? String(event.channel_id) : null,
    payment_type: event.payment_type ? String(event.payment_type) : null,
    status: event.status ? String(event.status) : 'preparing',
    total_cents: Number(event.total_cents),
    discount_cents: Number(event.discount_cents || 0),
    item_count: event.items.reduce((total, item) => total + item.quantity, 0),
    items: event.items.map((item) => ({
      order_item_id: item.order_item_id ? String(item.order_item_id) : null,
      product_id: String(item.product_id),
      quantity: Number(item.quantity),
      unit_price_cents: Number(item.unit_price_cents),
      item_discount_cents: Number(item.item_discount_cents || 0),
    })),
    event_timestamp: new Date(event.timestamp).toISOString(),
  };
}

function dateParts(isoTimestamp) {
  const date = isoTimestamp.slice(0, 10);
  const [year, month, day] = date.split('-');
  return { date, year, month, day };
}

async function promote() {
  const landingObjects = await listObjects('landing', 'orders/');
  if (landingObjects.length === 0) {
    console.log('Aucun événement dans landing/orders : aucune promotion effectuée.');
    return;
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

  console.log(`Landing lu     : ${landingObjects.length} événement(s)`);
  console.log(`Silver produit : ${landingObjects.length - rejectedCount} commande(s)`);
  console.log(`Rejets bronze  : ${rejectedCount}`);
  console.log(`Gold produit   : ${dailyOrders.size} agrégat(s) journalier(s)`);
}

promote().catch((error) => {
  console.error('Promotion lakehouse interrompue :', error.message);
  process.exitCode = 1;
});
