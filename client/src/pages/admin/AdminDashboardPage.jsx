import { Boxes, CircleDollarSign, ShoppingCart, Users } from 'lucide-react';
import PageIntro from '../../components/common/PageIntro.jsx';

const indicators = [
  { label: 'Chiffre d’affaires', value: '—', note: 'API à connecter', icon: CircleDollarSign },
  { label: 'Commandes', value: '—', note: 'Order Service', icon: ShoppingCart },
  { label: 'Produits actifs', value: '—', note: 'Product Service', icon: Boxes },
  { label: 'Utilisateurs', value: '—', note: 'Auth Service', icon: Users },
];

export default function AdminDashboardPage() {
  return (
    <>
      <PageIntro eyebrow="Administration" title="Vue générale" description="Les indicateurs seront calculés à partir des microservices." />
      <section className="indicator-grid">
        {indicators.map(({ label, value, note, icon: Icon }) => (
          <article className="indicator-card" key={label}>
            <span className="indicator-icon"><Icon size={22} /></span>
            <p>{label}</p>
            <strong>{value}</strong>
            <small>{note}</small>
          </article>
        ))}
      </section>
      <section className="dashboard-panel">
        <div><p className="eyebrow">Activité</p><h2>Évolution des ventes</h2></div>
        <div className="chart-placeholder"><span>Le graphique apparaîtra quand l’API de statistiques sera disponible.</span></div>
      </section>
    </>
  );
}
