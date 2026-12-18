const { PutObjectCommand, HeadBucketCommand, CreateBucketCommand } = require('@aws-sdk/client-s3');
const { Kafka, logLevel } = require('kafkajs');
const { createRustfsClient } = require('./s3Client');
const { promote } = require('./promoteLakehouse');

// 1. Configuration du client S3 pour RustFS
const s3 = createRustfsClient();

// 2. Configuration du Consumer Kafka
const kafkaBrokers = (process.env.KAFKA_BROKER || 'localhost:9092,localhost:9094,localhost:9096')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const kafka = new Kafka({
  clientId: 'lakehouse-ingestion-worker',
  brokers: kafkaBrokers,
  logLevel: logLevel.NOTHING,
});

const consumer = kafka.consumer({ groupId: 'lakehouse-landing-group' });

// Fonction pour s'assurer que les buckets existent dans RustFS
async function ensureBucketsExist(bucketNames) {
  for (const bucket of bucketNames) {
    try {
      await s3.send(new HeadBucketCommand({ Bucket: bucket }));
    } catch {
      try {
        console.log(`Création du bucket '${bucket}' dans RustFS...`);
        await s3.send(new CreateBucketCommand({ Bucket: bucket }));
        console.log(`Bucket '${bucket}' créé avec succès.`);
      } catch (err) {
        console.warn(`Note sur le bucket '${bucket}' :`, err.message);
      }
    }
  }
}

let promoting = false;
let pendingPromotion = false;

async function schedulePromotion() {
  if (promoting) {
    pendingPromotion = true;
    return;
  }
  promoting = true;
  try {
    do {
      pendingPromotion = false;
      const stats = await promote({ quiet: true });
      if (stats) {
        console.log(
          `[Lakehouse Médaillon] Promotion auto : ${stats.silverCount} commande(s) en silver, ${stats.rejectedCount} rejet(s) bronze, ${stats.goldDays} agrégat(s) gold.`
        );
      }
    } while (pendingPromotion);
  } finally {
    promoting = false;
  }
}

async function startIngestion() {
  console.log('Démarrage du worker d\'ingestion Kafka ➔ RustFS (Landing + Promotion Médaillon auto)...');

  // 1. S'assurer que les 4 zones du Lakehouse existent dans RustFS
  await ensureBucketsExist(['landing', 'bronze', 'silver', 'gold']);

  // 2. Connexion à Kafka
  await consumer.connect();
  console.log('Connecté à Kafka.');

  // fromBeginning: true permet de récupérer aussi les messages déjà envoyés lors de votre test précédent !
  await consumer.subscribe({ topic: 'market.orders', fromBeginning: true });
  console.log('Écoute active du topic "market.orders"... En attente de commandes...');

  // 3. Traitement de chaque message reçu
  await consumer.run({
    eachMessage: async ({ topic, partition, message }) => {
      try {
        const rawPayload = message.value.toString();
        const eventData = JSON.parse(rawPayload);

        const orderId = eventData.order_id || `order-${Date.now()}`;
        const dateStr = (eventData.timestamp || new Date().toISOString()).slice(0, 10);
        const [year, month, day] = dateStr.split('-');

        // Partitionnement temporel standard du Lakehouse : orders/year=AAAA/month=MM/day=JJ/
        const s3Key = `orders/year=${year}/month=${month}/day=${day}/${orderId}.json`;

        // Écriture de l'objet brut dans le bucket 'landing' de RustFS
        await s3.send(
          new PutObjectCommand({
            Bucket: 'landing',
            Key: s3Key,
            Body: JSON.stringify(eventData, null, 2),
            ContentType: 'application/json',
          })
        );


        console.log(`[Lakehouse Landing] Commande ${orderId} stockée avec succès -> landing/${s3Key}`);
        await schedulePromotion();
      } catch (err) {
        console.error('Erreur lors du stockage dans RustFS :', err.message);
      }
    },
  });
}

let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  console.log('\nArrêt du worker d\'ingestion Lakehouse...');
  await consumer.disconnect().catch(() => {});
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

async function startWithRetry() {
  while (!stopping) {
    try {
      await startIngestion();
      return;
    } catch (err) {
      console.warn(`[Lakehouse] Kafka ou RustFS indisponible (${err.message}). Nouvelle tentative dans 5s...`);
      await consumer.disconnect().catch(() => {});
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }
}

if (require.main === module) {
  startWithRetry();
}

module.exports = { startIngestion, schedulePromotion };
