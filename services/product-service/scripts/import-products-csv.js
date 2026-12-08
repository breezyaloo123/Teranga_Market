'use strict';
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const connectDB = require('../src/config/db');
const Catalog = require('../src/models/Catalog');
const { resolveCategoryPhoto } = require('./generate-product-images');

/** Parse une ligne CSV en gérant les champs entre guillemets et les virgules internes. */
function parseCsvLine(line) {
  const fields = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function readCsvRows(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];
  const headers = parseCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const values = parseCsvLine(line);
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = values[idx] ?? '';
    });
    return obj;
  });
}

async function run() {
  const dataDir = path.resolve(__dirname, '..', '..', '..', 'data', 'raw');
  const productCsv = path.join(dataDir, 'PRODUCT.csv');
  const categoryCsv = path.join(dataDir, 'CATEGORY.csv');
  const priceCsv = path.join(dataDir, 'PRICE_CHANGE.csv');

  const categoryRows = fs.existsSync(categoryCsv) ? readCsvRows(categoryCsv) : [];
  const categoryMap = new Map(categoryRows.map((c) => [c.category_id, c.category_name]));

  const priceRows = fs.existsSync(priceCsv) ? readCsvRows(priceCsv) : [];
  const latestPriceMap = new Map();
  for (const row of priceRows) {
    const yw = Number(row.year) * 100 + Number(row.week);
    const cents = Math.round(Number(row.unit_price) * 100);
    if (!Number.isFinite(yw) || !Number.isFinite(cents) || cents <= 0) continue;
    const prev = latestPriceMap.get(row.product_id);
    if (!prev || yw >= prev.yw) {
      latestPriceMap.set(row.product_id, { yw, cents });
    }
  }

  const productRows = readCsvRows(productCsv);
  const nowFrench = new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' });

  const operations = [];
  for (const row of productRows) {
    const sku = row.product_id;
    const match = sku.match(/\d+/);
    if (!match) continue;
    const numericId = Number(match[0]);
    if (!Number.isInteger(numericId) || numericId <= 0) continue;

    const category = categoryMap.get(row.category_id) || row.category_id || 'Non classé';
    const priceCents = latestPriceMap.get(sku)?.cents || 1990;

    operations.push({
      updateOne: {
        filter: { product_id: numericId },
        update: {
          $set: {
            product_id: numericId,
            sku,
            brand: row.brand || '',
            name: row.sku_name || `Produit ${sku}`,
            category,
            price_cents: priceCents,
            image_url: resolveCategoryPhoto(category),
            updatedAt: nowFrench,
          },
          $setOnInsert: {
            status: 'active',
            attributes: {},
            black_friday: { active: false, label: '', discount_pct: 0, promo_code: '' },
            createdAt: nowFrench,
          },
        },
        upsert: true,
      },
    });
  }

  await connectDB();
  const result = await Catalog.bulkWrite(operations);
  const totalCount = await Catalog.countDocuments();

  console.log(
    JSON.stringify({
      csv_rows: productRows.length,
      upserted: result.upsertedCount,
      matched: result.matchedCount,
      modified: result.modifiedCount,
      total_catalog_docs: totalCount,
    })
  );

  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('Erreur import PRODUCT.csv :', err);
  process.exit(1);
});
