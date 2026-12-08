'use strict';
const { z } = require('zod');
const promos = require('../models/promotionModel');
const { catalog } = require('../config/clients');

const DateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'format AAAA-MM-JJ');

const PromotionBody = z.object({
  promo_id: z.string().trim().min(2).max(40),
  promo_type: z.enum(['PCT_OFF', 'FLAT_OFF', 'BOGO']),
  start_date: DateStr,
  end_date: DateStr,
  discount_value: z.number().nonnegative().max(100000),
});

const BlackFridayBody = z.object({
  active: z.boolean(),
  promo_id: z.string().trim().min(2).max(40).default('BF2026'),
  promo_type: z.enum(['PCT_OFF', 'FLAT_OFF', 'BOGO']).default('PCT_OFF'),
  discount_value: z.number().min(0).max(10000).default(30),
  start_date: DateStr.optional(),
  end_date: DateStr.optional(),
  label: z.string().trim().max(80).optional(),
});

function todayIso() {
  return new Date().toLocaleDateString('en-CA');
}

function addDaysIso(days) {
  return new Date(Date.now() + days * 86400000).toLocaleDateString('en-CA');
}

async function syncMongoBlackFriday(payload, log) {
  if (!catalog) return null;
  try {
    const r = await catalog.request('POST', '/api/products/black-friday', payload);
    return r.data;
  } catch (err) {
    log?.warn({ err: err.message }, 'synchronisation Black Friday MongoDB impossible');
    return null;
  }
}

async function getActiveCampaign(_req, res) {
  const campaign = await promos.findActiveBlackFriday();
  res.json({ active: Boolean(campaign), campaign });
}

async function listPromotions(_req, res) {
  res.json({ items: await promos.listAll() });
}

async function createPromotion(req, res) {
  const b = PromotionBody.parse(req.body);
  const saved = await promos.upsertPromotion({
    ...b,
    promo_id: b.promo_id.toUpperCase(),
  });
  res.status(201).json(saved);
}

async function configureBlackFriday(req, res) {
  const b = BlackFridayBody.parse(req.body);
  const code = b.promo_id.toUpperCase();
  const normalizedCode = code.startsWith('BF') ? code : `BF-${code}`;

  if (!b.active) {
    await promos.deactivateBlackFriday();
    const mongoSync = await syncMongoBlackFriday({ active: false, discount_pct: 0, label: '', promo_code: '' }, req.log);
    return res.json({ active: false, campaign: null, catalog_sync: mongoSync });
  }

  const startDate = b.start_date || todayIso();
  const endDate = b.end_date || addDaysIso(7);
  const campaign = await promos.upsertPromotion({
    promo_id: normalizedCode,
    promo_type: b.promo_type,
    start_date: startDate,
    end_date: endDate,
    discount_value: b.discount_value,
  });

  const discountPct = b.promo_type === 'PCT_OFF' ? Math.min(90, b.discount_value) : 0;
  const label = b.label || (b.promo_type === 'PCT_OFF'
    ? `Black Friday -${discountPct}%`
    : `Black Friday (${normalizedCode})`);

  const mongoSync = await syncMongoBlackFriday(
    { active: true, discount_pct: discountPct, label, promo_code: normalizedCode },
    req.log
  );

  return res.json({ active: true, campaign, catalog_sync: mongoSync });
}

module.exports = {
  getActiveCampaign,
  listPromotions,
  createPromotion,
  configureBlackFriday,
};
