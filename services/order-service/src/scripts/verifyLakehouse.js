const path = require('path');
const dotenv = require('dotenv');
const { GetObjectCommand, ListObjectsV2Command, S3Client } = require('@aws-sdk/client-s3');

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

async function readJson(bucket, key) {
  const object = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  return JSON.parse(await object.Body.transformToString());
}

async function main() {
  const landing = await s3.send(new ListObjectsV2Command({ Bucket: 'landing', Prefix: 'orders/' }));
  const latest = [...(landing.Contents || [])]
    .sort((first, second) => new Date(second.LastModified) - new Date(first.LastModified))[0];

  if (!latest) throw new Error('Aucun objet landing/orders à vérifier.');

  const bronze = await readJson('bronze', latest.Key);
  const silver = await readJson('silver', latest.Key);
  const date = silver.event_timestamp.slice(0, 10);
  const [year, month, day] = date.split('-');
  const goldKey = `orders/daily/year=${year}/month=${month}/day=${day}/summary.json`;
  const gold = await readJson('gold', goldKey);

  if (!bronze.metadata?.valid) throw new Error('Le dernier événement est invalide en bronze.');
  if (silver.order_id !== bronze.payload?.order_id) throw new Error('Incohérence bronze/silver.');
  if (!Number.isInteger(gold.order_count) || gold.order_count < 1) {
    throw new Error('Agrégat gold invalide.');
  }

  console.log(`✓ Landing : ${latest.Key}`);
  console.log(`✓ Bronze  : validation et traçabilité présentes`);
  console.log(`✓ Silver  : commande normalisée ${silver.order_id}`);
  console.log(`✓ Gold    : ${goldKey} (${gold.order_count} commande(s))`);
  console.log('\nZones landing, bronze, silver et gold validées.');
}

main().catch((error) => {
  console.error('Vérification lakehouse interrompue :', error.message);
  process.exitCode = 1;
});
