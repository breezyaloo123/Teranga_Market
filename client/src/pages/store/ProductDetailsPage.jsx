import { ArrowLeft, Bike, Check, Headphones, House, Package, ShoppingCart, Zap } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import EmptyState from '../../components/common/EmptyState.jsx';
import { demoProducts } from '../../mocks/products.js';
import { formatCurrency } from '../../utils/formatCurrency.js';

const categoryIcons = { Mobilité: Bike, Accessoires: Package, Maison: House, Électronique: Headphones };

export default function ProductDetailsPage() {
  const { productId } = useParams();
  const product = demoProducts.find((item) => item.product_id === Number(productId));

  if (!product) {
    return (
      <div className="container page-container">
        <EmptyState title="Produit introuvable" description={`Aucun produit ne correspond à l’identifiant ${productId}.`}>
          <Link className="button button-primary" to="/produits">Retour au catalogue</Link>
        </EmptyState>
      </div>
    );
  }

  const Icon = categoryIcons[product.category] ?? Package;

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
          <p className="product-details-description">{product.description}</p>
          <strong className="product-details-price">{formatCurrency(product.price_cents)}</strong>

          <div className="product-attributes">
            <div><span>Couleur</span><strong>{product.attributes.couleur}</strong></div>
            {product.attributes.vitesse && <div><span>Vitesse</span><strong>{product.attributes.vitesse} km/h</strong></div>}
            <div><span>Énergie</span><strong>{product.attributes.electrique ? 'Électrique' : 'Sans batterie'}</strong></div>
          </div>

          <div className="availability"><Check size={18} /> Produit actif dans le catalogue</div>
          {product.attributes.electrique && <div className="product-note"><Zap size={18} /> Modèle électrique rechargeable</div>}
          <button className="button button-primary product-cart-button" type="button" disabled title="Le panier sera développé à la prochaine étape">
            <ShoppingCart size={19} /> Ajouter au panier — prochaine étape
          </button>
        </div>
      </article>
    </div>
  );
}
