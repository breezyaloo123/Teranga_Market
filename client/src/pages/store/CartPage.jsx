import { Link } from 'react-router-dom';
import EmptyState from '../../components/common/EmptyState.jsx';
import PageIntro from '../../components/common/PageIntro.jsx';

export default function CartPage() {
  return (
    <div className="container page-container">
      <PageIntro eyebrow="Votre sélection" title="Panier" description="Les produits ajoutés seront conservés dans un contexte React." />
      <EmptyState title="Votre panier est vide" description="Ajoutez bientôt vos premiers produits depuis le catalogue.">
        <Link className="button button-primary" to="/produits">Parcourir les produits</Link>
      </EmptyState>
    </div>
  );
}
