import { CheckCircle2, Package } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import EmptyState from '../../components/common/EmptyState.jsx';
import PageIntro from '../../components/common/PageIntro.jsx';
import useAuth from '../../hooks/useAuth.js';
import useCart from '../../hooks/useCart.js';
import { createOrder } from '../../services/orderService.js';
import { formatCurrency } from '../../utils/formatCurrency.js';

export default function CheckoutPage() {
  const navigate = useNavigate();
  const { accessToken, logout, user } = useAuth();
  const { clearCart, items, subtotalCents } = useCart();
  const [createdOrder, setCreatedOrder] = useState(null);
  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleOrder() {
    setError(null);
    setIsSubmitting(true);

    try {
      const response = await createOrder({
        accessToken,
        items,
        totalCents: subtotalCents,
      });

      setCreatedOrder(response.order);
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
            <span>Total</span><strong>{formatCurrency(createdOrder.total_cents ?? subtotalCents)}</strong>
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

      {error && <p className="form-message form-message-error" role="alert">{error.message}</p>}

      <div className="checkout-layout">
        <section className="checkout-items" aria-label="Articles à commander">
          {items.map((item) => (
            <article className="checkout-item" key={item.product_id}>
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
          <div><span>Canal</span><strong>Web</strong></div>
          <div className="checkout-total"><span>Total</span><strong>{formatCurrency(subtotalCents)}</strong></div>
          <button className="button button-primary button-full" type="button" onClick={handleOrder} disabled={isSubmitting}>
            {isSubmitting ? 'Enregistrement…' : 'Confirmer la commande'}
          </button>
          <p>La commande sera rattachée automatiquement à votre identité JWT.</p>
        </aside>
      </div>
    </div>
  );
}
