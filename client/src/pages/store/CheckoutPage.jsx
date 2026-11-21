import PageIntro from '../../components/common/PageIntro.jsx';

export default function CheckoutPage() {
  return (
    <div className="container page-container narrow-page">
      <PageIntro eyebrow="Finalisation" title="Passer la commande" description="Ce formulaire sera activé après le panier et la connexion au service de commandes." />
      <section className="placeholder-panel"><p>Adresse, livraison, récapitulatif et paiement apparaîtront ici.</p></section>
    </div>
  );
}
