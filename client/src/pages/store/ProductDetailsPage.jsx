import { ArrowLeft, Bike, Check, Headphones, House, Package, ShoppingCart, Zap } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import EmptyState from '../../components/common/EmptyState.jsx';
import LoadingState from '../../components/common/LoadingState.jsx';
import useCart from '../../hooks/useCart.js';
import useProduct from '../../hooks/useProduct.js';
import { formatCurrency } from '../../utils/formatCurrency.js';

const categoryIcons = { Mobilité: Bike, Accessoires: Package, Maison: House, Électronique: Headphones };

export default function ProductDetailsPage() {
  const { productId } = useParams();
  const { addProduct } = useCart();
  const [wasAdded, setWasAdded] = useState(false);
  const { product, isLoading, error, retry, isValidProductId } = useProduct(productId);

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

  const handleAddToCart = () => {
    addProduct(product);
    setWasAdded(true);
    window.setTimeout(() => setWasAdded(false), 1600);
  };

  return (
    <div className="container page-container product-details-page">
      <Link className="back-link" to="/produits"><ArrowLeft size={18} /> Retour au catalogue</Link>
      <article className="product-details-grid">
        <div className="product-details-visual">
          <span>{product.category}</span>
          <Icon size={150} strokeWidth={1} aria-hidden="true" />
        </div>
        <div className="product-details-content">
          <p className="eyebrow">Produit n° {product.product_id}</p>
          <h1>{product.name}</h1>
          <p className="product-details-description">{description}</p>
          <strong className="product-details-price">{formatCurrency(product.price_cents)}</strong>

          <div className="product-attributes">
            <div><span>Couleur</span><strong>{attributes.couleur || 'Non renseignée'}</strong></div>
            {attributes.vitesse != null && <div><span>Vitesse</span><strong>{attributes.vitesse} km/h</strong></div>}
            <div><span>Énergie</span><strong>{energy}</strong></div>
          </div>

          <div className="availability"><Check size={18} /> Produit actif dans le catalogue</div>
          {attributes.electrique === true && <div className="product-note"><Zap size={18} /> Modèle électrique rechargeable</div>}
          <button className="button button-primary product-cart-button" type="button" onClick={handleAddToCart}>
            <ShoppingCart size={19} /> {wasAdded ? 'Produit ajouté au panier' : 'Ajouter au panier'}
          </button>
        </div>
      </article>
    </div>
  );
}
