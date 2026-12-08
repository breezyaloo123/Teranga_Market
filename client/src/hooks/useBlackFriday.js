import { useCallback, useEffect, useState } from 'react';
import { fetchActiveBlackFriday } from '../services/adminService.js';

export function computeProductBlackFriday(product, activeCampaign = null) {
  const basePriceCents = Number(product?.price_cents || 0);
  if (basePriceCents <= 0) {
    return { hasPromo: false, basePriceCents, promoPriceCents: basePriceCents, discountPct: 0, promoLabel: '' };
  }

  const bf = product?.black_friday;
  if (bf?.active && Number(bf.discount_pct) > 0) {
    const pct = Math.min(90, Math.round(Number(bf.discount_pct)));
    const promoPrice = product.effective_price_cents && product.effective_price_cents < basePriceCents
      ? product.effective_price_cents
      : Math.max(1, Math.round(basePriceCents * (1 - pct / 100)));
    return {
      hasPromo: promoPrice < basePriceCents,
      basePriceCents,
      promoPriceCents: promoPrice,
      discountPct: pct,
      promoLabel: bf.label || `Black Friday -${pct}%`,
    };
  }

  if (activeCampaign) {
    const type = String(activeCampaign.promo_type || '').toUpperCase();
    const val = Number(activeCampaign.discount_value || 0);
    if (type === 'PCT_OFF' && val > 0) {
      const pct = Math.min(90, Math.round(val));
      const promoPrice = Math.max(1, Math.round(basePriceCents * (1 - pct / 100)));
      return {
        hasPromo: promoPrice < basePriceCents,
        basePriceCents,
        promoPriceCents: promoPrice,
        discountPct: pct,
        promoLabel: `Black Friday -${pct}%`,
      };
    }
    if (type === 'FLAT_OFF' && val > 0) {
      const offCents = Math.round(val * 100);
      const promoPrice = Math.max(1, basePriceCents - offCents);
      const pct = Math.round(((basePriceCents - promoPrice) / basePriceCents) * 100);
      return {
        hasPromo: promoPrice < basePriceCents,
        basePriceCents,
        promoPriceCents: promoPrice,
        discountPct: pct,
        promoLabel: `-${val} €`,
      };
    }
  }

  return { hasPromo: false, basePriceCents, promoPriceCents: basePriceCents, discountPct: 0, promoLabel: '' };
}

export function computeClientPromoPreview(subtotalCents, itemCount, campaign) {
  if (!campaign || subtotalCents <= 0) {
    return { discountCents: 0, netTotalCents: subtotalCents };
  }
  const type = String(campaign.promo_type || '').toUpperCase();
  const value = Number(campaign.discount_value || 0);
  let discount = 0;
  if (type === 'PCT_OFF' && value > 0) {
    discount = Math.round(subtotalCents * (Math.min(value, 100) / 100));
  } else if (type === 'FLAT_OFF' && value > 0) {
    discount = Math.round(value * 100);
  } else if (type === 'BOGO' && itemCount >= 2) {
    discount = Math.round(subtotalCents * 0.25);
  }
  discount = Math.min(Math.max(0, subtotalCents - 1), discount);
  return { discountCents: discount, netTotalCents: subtotalCents - discount };
}

export default function useBlackFriday() {
  const [state, setState] = useState({ active: false, campaign: null, isLoading: true });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchActiveBlackFriday({ signal: controller.signal })
      .then((res) => {
        setState({
          active: Boolean(res?.active && res?.campaign),
          campaign: res?.campaign || null,
          isLoading: false,
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setState({ active: false, campaign: null, isLoading: false });
        }
      });
    return () => controller.abort();
  }, [version]);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  return { ...state, refresh };
}
