import { AlertCircle, ArrowLeft, Bike, Check, Headphones, House, Package, ShoppingCart, Zap } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import EmptyState from '../../components/common/EmptyState.jsx';
import LoadingState from '../../components/common/LoadingState.jsx';
import useBlackFriday, { computeProductBlackFriday } from '../../hooks/useBlackFriday.js';
import useCart from '../../hooks/useCart.js';
import useProduct from '../../hooks/useProduct.js';
import { formatCurrency } from '../../utils/formatCurrency.js';

const categoryIcons = { Mobilité: Bike, Accessoires: Package, Maison: House, Électronique: Headphones };

export default function ProductDetailsPage() {
  const { productId } = useParams();
  const { addProduct } = useCart();
  const [wasAdded, setWasAdded] = useState(false);
  const [imgError, setImgError] = useState(false);
  const { product, isLoading, error, retry, isValidProductId } = useProduct(productId);
  const { active: bfActive, campaign } = useBlackFriday();

  if (isLoading) {
    return (
      <div className="container page-container">
        <LoadingState message="Chargement du produit…" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="container page-container">
        <EmptyState className="error-state" title="Produit indisponible" description={error.message}>
          <div className="state-actions">
            <button className="button button-primary" type="button" onClick={retry}>Réessayer</button>
            <Link className="button button-outline" to="/produits">Retour au catalogue</Link>
          </div>
        </EmptyState>
      </div>
    );
  }

  if (!isValidProductId || !product) {
    return (
      <div className="container page-container">
        <EmptyState title="Produit introuvable" description={`Aucun produit ne correspond à l’identifiant ${productId}.`}>
          <Link className="button button-primary" to="/produits">Retour au catalogue</Link>
        </EmptyState>
      </div>
    );
  }

  if (product.status !== 'active') {
    return (
      <div className="container page-container">
        <EmptyState title="Produit non publié" description="Ce produit n’est actuellement pas disponible dans la boutique.">
          <Link className="button button-primary" to="/produits">Retour au catalogue</Link>
        </EmptyState>
      </div>
    );
  }

  const Icon = categoryIcons[product.category] ?? Package;
  const attributes = product.attributes ?? {};
  const description = product.description || 'Description non renseignée dans le catalogue.';
  const energy = attributes.electrique == null
    ? 'Non renseignée'
    : attributes.electrique
      ? 'Électrique'
      : 'Sans batterie';

  const { hasPromo, basePriceCents, promoPriceCents, discountPct, promoLabel } = computeProductBlackFriday(product, bfActive ? campaign : null);
  const hasImage = Boolean(product.image_url && !imgError);
  const isOutOfStock = product.in_stock === false || product.stock_available === 0;

  const handleAddToCart = () => {
    if (isOutOfStock) return;
    addProduct(product);
    setWasAdded(true);
    window.setTimeout(() => setWasAdded(false), 1600);
  };

  return (
    <div className="container page-container product-details-page">
      <Link className="back-link" to="/produits"><ArrowLeft size={18} /> Retour au catalogue</Link>
      <article className={`product-details-grid${isOutOfStock ? ' is-out-of-stock' : ''}`}>
        <div className="product-details-visual">
          <span>{product.category}</span>
          {hasPromo && <span className="bf-badge">{promoLabel || `Black Friday -${discountPct}%`}</span>}
          {hasImage ? (
            <img
              className="product-details-image"
              src={product.image_url}
              alt={product.name}
              onError={() => setImgError(true)}
            />
          ) : (
            <Icon size={150} strokeWidth={1} aria-hidden="true" />
          )}
          {isOutOfStock && <span className="out-of-stock-bar">Rupture de stock</span>}
        </div>
        <div className="product-details-content">
          <p className="eyebrow">Produit n° {product.product_id}</p>
          <h1>{product.name}</h1>
          <p className="product-details-description">{description}</p>
          <div className="product-details-price">
            {hasPromo && (
              <div className="price-old-row">
                <del className="price-old">{formatCurrency(basePriceCents)}</del>
                {discountPct > 0 && <span className="bf-pct-pill">-{discountPct}%</span>}
              </div>
            )}
            <strong>{formatCurrency(hasPromo ? promoPriceCents : basePriceCents)}</strong>
          </div>

          <div className="product-attributes">
            <div><span>Couleur</span><strong>{attributes.couleur || 'Non renseignée'}</strong></div>
            {attributes.vitesse != null && <div><span>Vitesse</span><strong>{attributes.vitesse} km/h</strong></div>}
            <div><span>Énergie</span><strong>{energy}</strong></div>
          </div>

          {isOutOfStock ? (
            <div className="availability is-inactive"><AlertCircle size={18} /> Rupture de stock (0 unité disponible)</div>
          ) : (
            <div className="availability">
              <Check size={18} />
              {typeof product.stock_available === 'number'
                ? `En stock (${product.stock_available} unité${product.stock_available > 1 ? 's' : ''} disponible${product.stock_available > 1 ? 's' : ''})`
                : 'Produit actif dans le catalogue'}
            </div>
          )}
          {attributes.electrique === true && <div className="product-note"><Zap size={18} /> Modèle électrique rechargeable</div>}
          <button
            className="button button-primary product-cart-button"
            type="button"
            onClick={handleAddToCart}
            disabled={isOutOfStock}
          >
            <ShoppingCart size={19} /> {isOutOfStock ? 'Rupture de stock' : wasAdded ? 'Produit ajouté au panier' : 'Ajouter au panier'}
          </button>
        </div>
      </article>
    </div>
  );
}
