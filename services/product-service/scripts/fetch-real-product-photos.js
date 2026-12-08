'use strict';
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const connectDB = require('../src/config/db');
const Catalog = require('../src/models/Catalog');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const HEADERS = { 'User-Agent': 'TerangaMarketCatalog/1.0 (contact@teranga-market.local)' };

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function fetchJsonWithRetry(url, retries = 3) {
  for (let attempt = 0; attempt < retries; attempt += 1) {
    try {
      const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(10000) });
      if (res.ok) return await res.json();
      if (res.status === 429 || res.status >= 500) {
        await sleep(1200 * (attempt + 1));
        continue;
      }
      return null;
    } catch {
      await sleep(1000 * (attempt + 1));
    }
  }
  return null;
}

async function findBrandImageUrls(brand) {
  const slug = slugify(brand);
  const brandUrl = `https://world.openfoodfacts.org/brand/${encodeURIComponent(slug)}.json?page_size=24&fields=image_front_url`;
  let data = await fetchJsonWithRetry(brandUrl, 2);
  let urls = (data?.products || [])
    .map((p) => p.image_front_url)
    .filter((u) => typeof u === 'string' && u.startsWith('https://') && /\.(jpg|jpeg|png|webp)(\?|$)/i.test(u));

  if (urls.length < 4) {
    await sleep(900);
    const searchUrl = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(brand)}&search_simple=1&action=process&json=1&page_size=20&fields=image_front_url`;
    data = await fetchJsonWithRetry(searchUrl, 2);
    const extra = (data?.products || [])
      .map((p) => p.image_front_url)
      .filter((u) => typeof u === 'string' && u.startsWith('https://') && /\.(jpg|jpeg|png|webp)(\?|$)/i.test(u));
    urls = [...new Set([...urls, ...extra])];
  }
  return urls;
}

async function downloadImage(url, destPath) {
  try {
    const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(10000) });
    if (!res.ok) return false;
    const ct = res.headers.get('content-type') || '';
    if (!ct.startsWith('image/')) return false;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 2500) return false;
    fs.writeFileSync(destPath, buf);
    return true;
  } catch {
    return false;
  }
}

const STUDIO_BY_CATEGORY = {
  'Beverages (Coffee/Malt)': ['/images/products/beverages.jpg', '/images/products/beverages-vanilla.jpg'],
  'Bottled Water': ['/images/products/bottled-water.jpg', '/images/products/bottled-water-sparkling.jpg'],
  'Breakfast Cereals': ['/images/products/breakfast-cereals.jpg'],
  'Confectionery': ['/images/products/confectionery.jpg'],
  'Culinary (Soups/Seasonings)': ['/images/products/culinary.jpg'],
  'Dairy & Nutrition': ['/images/products/dairy-nutrition.jpg'],
  'Health Science & Nutrition Add-ons': ['/images/products/health-science.jpg'],
  'Infant Nutrition': ['/images/products/infant-nutrition.jpg'],
  'Informatique': ['/images/products/informatique.jpg'],
  'Petcare': ['/images/products/petcare.jpg'],
  'Others': ['/images/products/others.jpg'],
  'Non classé': [
    '/images/products/others.jpg',
    '/images/products/beverages-vanilla.jpg',
    '/images/products/bottled-water-sparkling.jpg',
    '/images/products/confectionery.jpg',
  ],
};

async function run() {
  const itemsDir = path.resolve(__dirname, '..', '..', '..', 'client', 'public', 'images', 'products', 'items');
  fs.mkdirSync(itemsDir, { recursive: true });

  await connectDB();
  const docs = await Catalog.find().sort({ product_id: 1 }).lean();

  // Compter combien de produits par marque pour savoir combien d'images télécharger
  const brandCounts = new Map();
  for (const d of docs) {
    if (d.brand) {
      brandCounts.set(d.brand, (brandCounts.get(d.brand) || 0) + 1);
    }
  }

  const brandPools = new Map();
  const seenUrls = new Set();

  for (const [brand, needCount] of brandCounts.entries()) {
    const slug = slugify(brand);
    const target = Math.min(Math.max(needCount, 4), 20);
    const existing = fs
      .readdirSync(itemsDir)
      .filter((f) => f.startsWith(`${slug}-`) && f.endsWith('.jpg') && fs.statSync(path.join(itemsDir, f)).size >= 2500)
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      .map((f) => `/images/products/items/${f}`);

    if (existing.length >= target) {
      brandPools.set(brand, existing);
      continue;
    }

    await sleep(1400);
    const urls = await findBrandImageUrls(brand);
    const localPaths = [...existing];

    for (let i = 0; i < urls.length && localPaths.length < target; i += 1) {
      const url = urls[i];
      if (seenUrls.has(url)) continue;
      seenUrls.add(url);
      const fileName = `${slug}-${localPaths.length + 1}.jpg`;
      const destPath = path.join(itemsDir, fileName);
      if (fs.existsSync(destPath) && fs.statSync(destPath).size >= 2500) {
        if (!localPaths.includes(`/images/products/items/${fileName}`)) {
          localPaths.push(`/images/products/items/${fileName}`);
        }
      } else if (await downloadImage(url, destPath)) {
        localPaths.push(`/images/products/items/${fileName}`);
      }
    }

    brandPools.set(brand, localPaths);
    console.log(`[Brand] ${brand}: ${localPaths.length} photos (needed ${needCount})`);
  }

  // Construire aussi des pools par catégorie à partir de toutes les photos téléchargées + photos studio
  const categoryPools = new Map();
  for (const d of docs) {
    const cat = d.category || 'Others';
    if (!categoryPools.has(cat)) {
      categoryPools.set(cat, [...(STUDIO_BY_CATEGORY[cat] || ['/images/products/others.jpg'])]);
    }
    const bp = d.brand ? (brandPools.get(d.brand) || []) : [];
    const pool = categoryPools.get(cat);
    for (const p of bp) {
      if (!pool.includes(p)) pool.push(p);
    }
  }

  // Assigner une image la plus unique possible à chaque produit (en garantissant zéro doublon dans la même catégorie)
  const brandCursor = new Map();
  const catCursor = new Map();
  const usedInCategory = new Map();
  const nowFrench = new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' });
  const operations = [];

  for (const d of docs) {
    const cat = d.category || 'Others';
    if (!usedInCategory.has(cat)) usedInCategory.set(cat, new Set());
    const catUsed = usedInCategory.get(cat);

    let chosen = null;
    const bp = d.brand ? (brandPools.get(d.brand) || []) : [];
    if (bp.length > 0) {
      const start = brandCursor.get(d.brand) || 0;
      for (let off = 0; off < bp.length; off += 1) {
        const cand = bp[(start + off) % bp.length];
        if (!catUsed.has(cand)) {
          chosen = cand;
          brandCursor.set(d.brand, (start + off + 1) % bp.length);
          break;
        }
      }
    }

    if (!chosen) {
      const cp = categoryPools.get(cat) || ['/images/products/others.jpg'];
      const start = catCursor.get(cat) || 0;
      for (let off = 0; off < cp.length; off += 1) {
        const cand = cp[(start + off) % cp.length];
        if (!catUsed.has(cand)) {
          chosen = cand;
          catCursor.set(cat, (start + off + 1) % cp.length);
          break;
        }
      }
      if (!chosen) {
        chosen = cp[start % cp.length];
        catCursor.set(cat, (start + 1) % cp.length);
      }
    }

    catUsed.add(chosen);
    operations.push({
      updateOne: {
        filter: { _id: d._id },
        update: { $set: { image_url: chosen, updatedAt: nowFrench } },
      },
    });
  }

  const res = operations.length > 0 ? await Catalog.bulkWrite(operations) : { modifiedCount: 0 };
  const uniqueImagesUsed = new Set(operations.map((o) => o.updateOne.update.$set.image_url)).size;
  const top4ByCat = new Map();
  for (let idx = 0; idx < docs.length; idx += 1) {
    const cat = docs[idx].category || 'Others';
    if (!top4ByCat.has(cat)) top4ByCat.set(cat, []);
    const arr = top4ByCat.get(cat);
    if (arr.length < 4) arr.push(operations[idx].updateOne.update.$set.image_url);
  }
  for (const [cat, arr] of top4ByCat.entries()) {
    console.log(`[Top4] ${cat}: ${new Set(arr).size}/${arr.length} unique`);
  }
  console.log(JSON.stringify({ total_products: docs.length, unique_images_assigned: uniqueImagesUsed, mongo_updated: res.modifiedCount }));
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('Erreur fetch-real-product-photos :', err);
  process.exit(1);
});
