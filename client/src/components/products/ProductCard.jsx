import { ArrowUpRight, Bike, Headphones, House, Package } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatCurrency } from '../../utils/formatCurrency.js';

const categoryVisuals = {
  Mobilité: { icon: Bike, className: 'product-visual-green' },
  Accessoires: { icon: Package, className: 'product-visual-ochre' },
  Maison: { icon: House, className: 'product-visual-cream' },
  Électronique: { icon: Headphones, className: 'product-visual-blue' },
};

export default function ProductCard({ product }) {
  const visual = categoryVisuals[product.category] ?? categoryVisuals.Accessoires;
  const Icon = visual.icon;
  const attributes = product.attributes ?? {};
  const description = product.description || 'Description non renseignée dans le catalogue.';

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
          <Link className="product-details-link" to={`/produits/${product.product_id}`} aria-label={`Détails de ${product.name}`}>
            <ArrowUpRight size={19} />
          </Link>
        </div>
      </div>
    </article>
  );
}
