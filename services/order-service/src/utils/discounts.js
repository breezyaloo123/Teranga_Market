'use strict';

/**
 * Calcule la remise par ligne et la remise totale d'une commande à partir d'une promotion active.
 * Garantit que le total net reste >= 1 centime dès lors que le brut est > 0 (contrainte paiement > 0).
 */
function applyPromotionToLines(lines, promo) {
  const grossTotal = lines.reduce((sum, l) => sum + l.quantity * l.unit, 0);
  if (!promo || grossTotal <= 0) {
    return {
      lines: lines.map((l) => ({ ...l, promo_id: null, discount: 0 })),
      grossTotal,
      discountTotal: 0,
      netTotal: grossTotal,
    };
  }

  const maxAllowedDiscount = Math.max(0, grossTotal - 1);
  const type = String(promo.promo_type || '').toUpperCase();
  const value = Number(promo.discount_value || 0);

  let remainingFlat = type === 'FLAT_OFF' ? Math.max(0, Math.round(value * 100)) : 0;
  let runningDiscount = 0;

  const computed = lines.map((l) => {
    const lineGross = l.quantity * l.unit;
    let lineDiscount = 0;

    if (type === 'PCT_OFF' && value > 0) {
      lineDiscount = Math.round(lineGross * (Math.min(value, 100) / 100));
    } else if (type === 'BOGO') {
      lineDiscount = Math.floor(l.quantity / 2) * l.unit;
    } else if (type === 'FLAT_OFF' && remainingFlat > 0) {
      lineDiscount = Math.min(lineGross, remainingFlat);
      remainingFlat -= lineDiscount;
    }

    const headRoom = Math.max(0, maxAllowedDiscount - runningDiscount);
    lineDiscount = Math.min(lineGross, lineDiscount, headRoom);
    runningDiscount += lineDiscount;

    return {
      ...l,
      promo_id: lineDiscount > 0 ? promo.promo_id : null,
      discount: lineDiscount,
    };
  });

  return {
    lines: computed,
    grossTotal,
    discountTotal: runningDiscount,
    netTotal: grossTotal - runningDiscount,
  };
}

module.exports = { applyPromotionToLines };
