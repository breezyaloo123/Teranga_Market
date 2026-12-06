require('dotenv').config();
const { connectKafkaProducer, disconnectKafkaProducer, publishOrderEvent } = require('../kafka/kafkaProducer');

async function testProducer() {
  console.log('Test du Producer Kafka pour le service Commande...');

  await connectKafkaProducer();

  // Commande 1: Standard (125.50 €)
  const order1 = {
    order_id: `ORD-STD-${Date.now()}`,
    customer_id: 'CUST-001',
    store_id: 'STORE-PARIS',
    channel_id: 'WEB',
    payment_type: 'credit_card',
    status: 'paid',
    total_cents: 12550, // 125.50 €
    discount_cents: 0,
    items: [
      { order_item_id: 'ITEM-1', product_id: 101, quantity: 1, unit_price_cents: 12550 }
    ],
  };

  // Commande 2: Forte Valeur VIP (780.00 € > 500 €) -> Déclenche l'alerte temps réel
  const order2 = {
    order_id: `ORD-VIP-${Date.now() + 10}`,
    customer_id: 'CUST-VIP-99',
    store_id: 'STORE-LYON',
    channel_id: 'MOBILE_APP',
    payment_type: 'paypal',
    status: 'paid',
    total_cents: 78000, // 780.00 €
    discount_cents: 0,
    items: [
      { order_item_id: 'ITEM-2', product_id: 202, quantity: 1, unit_price_cents: 78000 }
    ],
  };

  await publishOrderEvent('ORDER_CREATED', order1);
  console.log(`Commande 1 envoyée : ${order1.order_id} (125.50 €)`);

  await publishOrderEvent('ORDER_CREATED', order2);
  console.log(`Commande 2 envoyée : ${order2.order_id} (780.00 € - ALERTE)`);

  await disconnectKafkaProducer();
}

testProducer().catch((err) => {
  console.error('Erreur lors du test Kafka :', err.message);
  process.exit(1);
});
