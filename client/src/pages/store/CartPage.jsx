import { Flame, Minus, Package, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import EmptyState from '../../components/common/EmptyState.jsx';
import PageIntro from '../../components/common/PageIntro.jsx';
import useBlackFriday, { computeClientPromoPreview } from '../../hooks/useBlackFriday.js';
import useCart from '../../hooks/useCart.js';
import { formatCurrency } from '../../utils/formatCurrency.js';

export default function CartPage() {
  const { items, itemCount, promoCode, setPromoCode, subtotalCents, updateQuantity, removeProduct, clearCart } = useCart();
  const { active: bfActive, campaign } = useBlackFriday();
  const { discountCents, netTotalCents } = computeClientPromoPreview(subtotalCents, itemCount, bfActive ? campaign : null);

  if (items.length === 0) {
    return (
      <div className="container page-container">
        <PageIntro eyebrow="Votre sélection" title="Panier" description="Votre panier est sauvegardé automatiquement sur cet appareil." />
        <EmptyState title="Votre panier est vide" description="Ajoutez vos premiers produits depuis le catalogue.">
          <Link className="button button-primary" to="/produits">Parcourir les produits</Link>
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="container page-container">
      <PageIntro eyebrow="Votre sélection" title="Panier" description="Vérifiez les produits et les quantités avant de passer votre commande.">
        <button className="cart-clear-button" type="button" onClick={clearCart}>Vider le panier</button>
      </PageIntro>

      <div className="cart-layout">
        <section className="cart-items" aria-label="Produits dans le panier">
          {items.map((item) => (
            <article className="cart-item" key={item.product_id}>
              <Link className="cart-item-visual" to={`/produits/${item.product_id}`} aria-label={`Voir ${item.name}`}>
                {item.image_url ? (
                  <img className="cart-item-image" src={item.image_url} alt={item.name} />
                ) : (
                  <Package size={36} strokeWidth={1.5} aria-hidden="true" />
                )}
              </Link>

              <div className="cart-item-information">
                <span>{item.category}</span>
                <h2><Link to={`/produits/${item.product_id}`}>{item.name}</Link></h2>
                <p>{formatCurrency(item.price_cents)} l’unité</p>
              </div>

              <div className="cart-quantity" aria-label={`Quantité de ${item.name}`}>
                <button type="button" onClick={() => updateQuantity(item.product_id, item.quantity - 1)} aria-label={`Retirer une unité de ${item.name}`}>
                  <Minus size={17} aria-hidden="true" />
                </button>
                <span aria-live="polite">{item.quantity}</span>
                <button type="button" onClick={() => updateQuantity(item.product_id, item.quantity + 1)} disabled={item.quantity >= 99} aria-label={`Ajouter une unité de ${item.name}`}>
                  <Plus size={17} aria-hidden="true" />
                </button>
              </div>

              <strong className="cart-line-total">{formatCurrency(item.price_cents * item.quantity)}</strong>

              <button className="cart-remove-button" type="button" onClick={() => removeProduct(item.product_id)} aria-label={`Supprimer ${item.name} du panier`}>
                <Trash2 size={18} aria-hidden="true" />
              </button>
            </article>
          ))}
        </section>

        <aside className="cart-summary" aria-label="Récapitulatif du panier">
          <div className="cart-summary-title"><ShoppingBag size={21} aria-hidden="true" /><h2>Récapitulatif</h2></div>
          <div className="cart-summary-row"><span>Sous-total</span><strong>{formatCurrency(subtotalCents)}</strong></div>
          {discountCents > 0 && (
            <div className="cart-summary-row bf-discount-row">
              <span><Flame size={15} aria-hidden="true" /> {campaign.promo_id}</span>
              <strong>-{formatCurrency(discountCents)}</strong>
            </div>
          )}
          <div className="cart-promo-box">
            <label htmlFor="cart-promo-code">Code promo (optionnel)</label>
            <input
              id="cart-promo-code"
              type="text"
              placeholder={campaign?.promo_id || 'Ex: BF2026'}
              value={promoCode}
              onChange={(event) => setPromoCode(event.target.value.toUpperCase())}
            />
          </div>
          <div className="cart-summary-row"><span>Livraison</span><span>Calculée à l’étape suivante</span></div>
          <div className="cart-summary-total"><span>Total provisoire</span><strong>{formatCurrency(netTotalCents)}</strong></div>
          <Link className="button button-primary button-full" to="/commande">Continuer vers la commande</Link>
          <Link className="cart-continue-link" to="/produits">Continuer mes achats</Link>
          <p>Le paiement ne sera demandé qu’après validation de l’adresse et de la livraison.</p>
        </aside>
      </div>
    </div>
  );
}
