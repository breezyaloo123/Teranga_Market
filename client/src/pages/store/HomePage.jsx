import { ArrowRight, BadgeCheck, PackageCheck, Truck } from 'lucide-react';
import { Link } from 'react-router-dom';
import useAuth from '../../hooks/useAuth.js';
import { isStaff } from '../../utils/roles.js';

const benefits = [
  { icon: BadgeCheck, title: 'Produits sélectionnés', text: 'Un catalogue clair avec des informations utiles.' },
  { icon: PackageCheck, title: 'Stock maîtrisé', text: 'Une disponibilité synchronisée avec nos entrepôts.' },
  { icon: Truck, title: 'Commande suivie', text: 'Chaque étape de la commande reste compréhensible.' },
];

export default function HomePage() {
  const { isAuthenticated, user } = useAuth();
  const showAdmin = isAuthenticated && isStaff(user);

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
              {showAdmin ? (
                <Link className="button button-secondary" to="/admin">Voir le tableau de bord</Link>
              ) : (
                <Link className="button button-secondary" to={isAuthenticated ? '/panier' : '/connexion'}>
                  {isAuthenticated ? 'Voir mon panier' : 'Se connecter'}
                </Link>
              )}
            </div>
          </div>
          <div className="hero-card" aria-label="Aperçu de la boutique">
            <span className="hero-card-label">Catalogue connecté</span>
            <strong>MongoDB → GraphQL → React</strong>
            <p>Consultez le catalogue en temps réel, passez commande en toute sécurité et suivez la disponibilité des stocks.</p>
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
