import { CheckCircle2, Flame, Package } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import EmptyState from '../../components/common/EmptyState.jsx';
import PageIntro from '../../components/common/PageIntro.jsx';
import useAuth from '../../hooks/useAuth.js';
import useBlackFriday, { computeClientPromoPreview } from '../../hooks/useBlackFriday.js';
import useCart from '../../hooks/useCart.js';
import { createOrder } from '../../services/orderService.js';
import { formatCurrency } from '../../utils/formatCurrency.js';

export default function CheckoutPage() {
  const navigate = useNavigate();
  const { accessToken, logout, user } = useAuth();
  const { clearCart, itemCount, items, promoCode, removeProduct, setPromoCode, subtotalCents, updateQuantity } = useCart();
  const { active: bfActive, campaign } = useBlackFriday();
  const { discountCents, netTotalCents } = computeClientPromoPreview(subtotalCents, itemCount, bfActive ? campaign : null);
  const [createdOrder, setCreatedOrder] = useState(null);
  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const stockIssue = error?.code === 'insufficient_stock' ? error.payload?.error?.details : null;
  const faultyItem = stockIssue?.product_id
    ? items.find((item) => String(item.product_id) === String(stockIssue.product_id))
    : null;
  const displayErrorMessage = stockIssue && faultyItem && !stockIssue.product_name
    ? (stockIssue.available === 0
      ? `Article indisponible : « ${faultyItem.name} » est actuellement en rupture de stock (0 unité disponible). Retirez-le de votre panier pour finaliser votre commande.`
      : `Stock insuffisant pour « ${faultyItem.name} » (${error.message}).`)
    : error?.message;

  async function handleOrder() {
    setError(null);
    setIsSubmitting(true);

    try {
      const response = await createOrder({
        accessToken,
        items,
        promoId: promoCode.trim() || undefined,
      });

      setCreatedOrder(response.order ?? response);
      clearCart();
    } catch (requestError) {
      if (requestError.status === 401) {
        logout();
        navigate('/connexion', { replace: true, state: { from: '/commande' } });
        return;
      }

      setError(requestError);
    } finally {
      setIsSubmitting(false);
    }
  }

  if (createdOrder) {
    return (
      <div className="container page-container narrow-page">
        <section className="order-success" aria-live="polite">
          <CheckCircle2 size={54} aria-hidden="true" />
          <p className="eyebrow">Commande confirmée</p>
          <h1>Merci pour votre commande</h1>
          <p>La commande <strong>{createdOrder.order_id}</strong> est enregistrée pour {user?.email}.</p>
          <div className="order-success-details">
            <span>Statut</span><strong>{createdOrder.status || 'pending'}</strong>
            {createdOrder.discount_cents > 0 && (
              <>
                <span>Remise ({createdOrder.promo_id || 'Black Friday'})</span>
                <strong>-{formatCurrency(createdOrder.discount_cents)}</strong>
              </>
            )}
            <span>Total</span><strong>{formatCurrency(createdOrder.total_cents ?? netTotalCents)}</strong>
          </div>
          <Link className="button button-primary" to="/produits">Retour au catalogue</Link>
        </section>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="container page-container narrow-page">
        <PageIntro eyebrow="Finalisation" title="Passer la commande" description="Ajoutez des produits avant de confirmer votre commande." />
        <EmptyState title="Votre panier est vide" description="Le catalogue reste accessible sans connexion.">
          <Link className="button button-primary" to="/produits">Parcourir les produits</Link>
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="container page-container narrow-page">
      <PageIntro eyebrow="Finalisation" title="Confirmer la commande" description={`Connecté en tant que ${user?.email}. Vérifiez les articles avant de confirmer.`} />

      {error && (
        <div className="form-message form-message-error checkout-error-box" role="alert">
          <p>{displayErrorMessage}</p>
          {faultyItem && (
            <div className="checkout-error-actions">
              {typeof stockIssue?.available === 'number' && stockIssue.available > 0 && (
                <button
                  className="button button-small button-secondary"
                  type="button"
                  onClick={() => {
                    updateQuantity(faultyItem.product_id, stockIssue.available);
                    setError(null);
                  }}
                >
                  Ajuster à {stockIssue.available} unité(s)
                </button>
              )}
              <button
                className="button button-small button-secondary"
                type="button"
                onClick={() => {
                  removeProduct(faultyItem.product_id);
                  setError(null);
                }}
              >
                Retirer « {faultyItem.name} » du panier
              </button>
              <Link className="checkout-error-link" to="/panier">Modifier mon panier</Link>
            </div>
          )}
        </div>
      )}

      <div className="checkout-layout">
        <section className="checkout-items" aria-label="Articles à commander">
          {items.map((item) => (
            <article
              className={`checkout-item${faultyItem?.product_id === item.product_id ? ' checkout-item-alert' : ''}`}
              key={item.product_id}
            >
              <span className="checkout-item-icon" aria-hidden="true"><Package size={24} /></span>
              <div>
                <h2>{item.name}</h2>
                <p>{item.quantity} × {formatCurrency(item.price_cents)}</p>
              </div>
              <strong>{formatCurrency(item.quantity * item.price_cents)}</strong>
            </article>
          ))}
        </section>

        <aside className="checkout-summary">
          <h2>Récapitulatif</h2>
          <div><span>Articles</span><strong>{items.reduce((total, item) => total + item.quantity, 0)}</strong></div>
          <div><span>Sous-total</span><strong>{formatCurrency(subtotalCents)}</strong></div>
          {discountCents > 0 && (
            <div className="bf-discount-row">
              <span><Flame size={15} aria-hidden="true" /> {campaign.promo_id}</span>
              <strong>-{formatCurrency(discountCents)}</strong>
            </div>
          )}
          <div className="cart-promo-box">
            <label htmlFor="checkout-promo-code">Code promo (optionnel)</label>
            <input
              id="checkout-promo-code"
              type="text"
              placeholder={campaign?.promo_id || 'Ex: BF2026'}
              value={promoCode}
              onChange={(event) => setPromoCode(event.target.value.toUpperCase())}
            />
          </div>
          <div><span>Canal</span><strong>Web</strong></div>
          <div className="checkout-total"><span>Total</span><strong>{formatCurrency(netTotalCents)}</strong></div>
          <button className="button button-primary button-full" type="button" onClick={handleOrder} disabled={isSubmitting}>
            {isSubmitting ? 'Enregistrement…' : 'Confirmer la commande'}
          </button>
          <p>La commande sera rattachée automatiquement à votre identité JWT.</p>
        </aside>
      </div>
    </div>
  );
}
