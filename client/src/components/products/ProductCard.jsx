import { ArrowUpRight, Bike, Headphones, House, Package, ShoppingCart } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import useCart from '../../hooks/useCart.js';
import { computeProductBlackFriday } from '../../hooks/useBlackFriday.js';
import { formatCurrency } from '../../utils/formatCurrency.js';

const categoryVisuals = {
  Mobilité: { icon: Bike, className: 'product-visual-green' },
  Accessoires: { icon: Package, className: 'product-visual-ochre' },
  Maison: { icon: House, className: 'product-visual-cream' },
  Électronique: { icon: Headphones, className: 'product-visual-blue' },
};

export default function ProductCard({ product, campaign = null }) {
  const { addProduct } = useCart();
  const [wasAdded, setWasAdded] = useState(false);
  const [imgError, setImgError] = useState(false);
  const visual = categoryVisuals[product.category] ?? categoryVisuals.Accessoires;
  const Icon = visual.icon;
  const attributes = product.attributes ?? {};
  const description = product.description || 'Description non renseignée dans le catalogue.';
  const { hasPromo, basePriceCents, promoPriceCents, discountPct, promoLabel } = computeProductBlackFriday(product, campaign);
  const hasImage = Boolean(product.image_url && !imgError);
  const isOutOfStock = product.in_stock === false || product.stock_available === 0;

  const handleAddToCart = () => {
    if (isOutOfStock) return;
    addProduct(product);
    setWasAdded(true);
    window.setTimeout(() => setWasAdded(false), 1600);
  };

  return (
    <article className={`product-card${isOutOfStock ? ' is-out-of-stock' : ''}`}>
      <Link className={`product-visual ${visual.className}`} to={`/produits/${product.product_id}`} aria-label={`Voir ${product.name}`}>
        <span className="product-category">{product.category}</span>
        {hasImage ? (
          <img
            className="product-card-image"
            src={product.image_url}
            alt={product.name}
            loading="lazy"
            onError={() => setImgError(true)}
          />
        ) : (
          <Icon size={72} strokeWidth={1.25} aria-hidden="true" />
        )}
        {hasPromo ? (
          <span className="bf-badge">{promoLabel || `Black Friday -${discountPct}%`}</span>
        ) : (
          attributes.electrique === true && <span className="electric-badge">Électrique</span>
        )}
        {isOutOfStock && <span className="out-of-stock-bar">Rupture de stock</span>}
      </Link>
      <div className="product-card-body">
        <div>
          <h2><Link to={`/produits/${product.product_id}`}>{product.name}</Link></h2>
          <p>{description}</p>
        </div>
        <div className="product-card-footer">
          <div className="price-stack">
            {hasPromo && (
              <div className="price-old-row">
                <del className="price-old">{formatCurrency(basePriceCents)}</del>
                {discountPct > 0 && <span className="bf-pct-pill">-{discountPct}%</span>}
              </div>
            )}
            <strong>{formatCurrency(hasPromo ? promoPriceCents : basePriceCents)}</strong>
          </div>
          <div className="product-card-actions">
            <button
              className="product-add-button"
              type="button"
              onClick={handleAddToCart}
              disabled={isOutOfStock}
              aria-label={isOutOfStock ? `${product.name} en rupture de stock` : `Ajouter ${product.name} au panier`}
            >
              <ShoppingCart size={18} aria-hidden="true" />
              <span>{isOutOfStock ? 'Rupture' : wasAdded ? 'Ajouté' : 'Ajouter'}</span>
            </button>
            <Link className="product-details-link" to={`/produits/${product.product_id}`} aria-label={`Détails de ${product.name}`}>
              <ArrowUpRight size={19} />
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
