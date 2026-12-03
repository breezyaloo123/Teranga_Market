import { ArrowUpRight, Bike, Headphones, House, Package, ShoppingCart } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import useCart from '../../hooks/useCart.js';
import { formatCurrency } from '../../utils/formatCurrency.js';

const categoryVisuals = {
  Mobilité: { icon: Bike, className: 'product-visual-green' },
  Accessoires: { icon: Package, className: 'product-visual-ochre' },
  Maison: { icon: House, className: 'product-visual-cream' },
  Électronique: { icon: Headphones, className: 'product-visual-blue' },
};

export default function ProductCard({ product }) {
  const { addProduct } = useCart();
  const [wasAdded, setWasAdded] = useState(false);
  const visual = categoryVisuals[product.category] ?? categoryVisuals.Accessoires;
  const Icon = visual.icon;
  const attributes = product.attributes ?? {};
  const description = product.description || 'Description non renseignée dans le catalogue.';

  const handleAddToCart = () => {
    addProduct(product);
    setWasAdded(true);
    window.setTimeout(() => setWasAdded(false), 1600);
  };

  return (
    <article className="product-card">
      <Link className={`product-visual ${visual.className}`} to={`/produits/${product.product_id}`} aria-label={`Voir ${product.name}`}>
        <span className="product-category">{product.category}</span>
        <Icon size={72} strokeWidth={1.25} aria-hidden="true" />
        {attributes.electrique === true && <span className="electric-badge">Électrique</span>}
      </Link>
      <div className="product-card-body">
        <div>
          <h2><Link to={`/produits/${product.product_id}`}>{product.name}</Link></h2>
          <p>{description}</p>
        </div>
        <div className="product-card-footer">
          <strong>{formatCurrency(product.price_cents)}</strong>
          <div className="product-card-actions">
            <button className="product-add-button" type="button" onClick={handleAddToCart} aria-label={`Ajouter ${product.name} au panier`}>
              <ShoppingCart size={18} aria-hidden="true" />
              <span>{wasAdded ? 'Ajouté' : 'Ajouter'}</span>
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
