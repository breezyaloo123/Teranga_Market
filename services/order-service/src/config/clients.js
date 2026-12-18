'use strict';
const { createClient } = require('../utils/resilience');
const logger = require('../utils/logger');

// Appels sortants avec la clé du compte technique (rôle service_account chez l'aval).
const headers = { 'x-api-key': process.env.SERVICE_API_KEY || '' };

module.exports = {
  inventory: createClient({ name: 'inventory', baseUrl: process.env.INVENTORY_URL || 'http://localhost:3002', headers, logger }),
  payments: createClient({ name: 'payments', baseUrl: process.env.PAYMENTS_URL || 'http://localhost:3003', headers, logger }),
  // Absent en mode dev : les prix sont alors fournis dans la commande
  catalog: process.env.CATALOG_URL
    ? createClient({ name: 'catalog', baseUrl: process.env.CATALOG_URL, headers, logger })
    : null,
};
