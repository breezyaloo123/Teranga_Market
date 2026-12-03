import { ArrowRight, BadgeCheck, PackageCheck, Truck } from 'lucide-react';
import { Link } from 'react-router-dom';

const benefits = [
  { icon: BadgeCheck, title: 'Produits sélectionnés', text: 'Un catalogue clair avec des informations utiles.' },
  { icon: PackageCheck, title: 'Stock maîtrisé', text: 'Une disponibilité synchronisée avec nos entrepôts.' },
  { icon: Truck, title: 'Commande suivie', text: 'Chaque étape de la commande reste compréhensible.' },
];

export default function HomePage() {
  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div className="hero-content">
            <p className="eyebrow">Bienvenue sur Teranga Market</p>
            <h1>Le marché en ligne pensé pour votre quotidien.</h1>
            <p>Découvrez une expérience d’achat simple, rapide et accessible sur tous vos écrans.</p>
            <div className="hero-actions">
              <Link className="button button-primary" to="/produits">Découvrir les produits <ArrowRight size={18} /></Link>
              <Link className="button button-secondary" to="/admin">Voir le tableau de bord</Link>
            </div>
          </div>
          <div className="hero-card" aria-label="Aperçu de la future boutique">
            <span className="hero-card-label">Catalogue connecté</span>
            <strong>MongoDB → GraphQL → React</strong>
            <p>La boutique interroge maintenant le Product Service et affiche clairement le chargement, les erreurs et un catalogue vide.</p>
            <div className="hero-card-progress"><span /></div>
          </div>
        </div>
      </section>

      <section className="container benefits-section">
        <div className="section-heading">
          <p className="eyebrow">Notre base de travail</p>
          <h2>Une interface construite progressivement</h2>
        </div>
        <div className="benefit-grid">
          {benefits.map(({ icon: Icon, title, text }) => (
            <article className="benefit-card" key={title}>
              <span><Icon size={23} /></span>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
