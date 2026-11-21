import PageIntro from '../../components/common/PageIntro.jsx';

export default function AdminProductsPage() {
  return <><PageIntro eyebrow="Catalogue" title="Gestion des produits" description="Créer, modifier, désactiver et supprimer les produits." /><section className="placeholder-panel">Le tableau des produits sera connecté à <code>GET /api/products</code>.</section></>;
}
