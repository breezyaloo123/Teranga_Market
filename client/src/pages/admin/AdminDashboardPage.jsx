import { Activity, Boxes, CircleDollarSign, ShoppingCart } from 'lucide-react';
import { Link } from 'react-router-dom';
import PageIntro from '../../components/common/PageIntro.jsx';
import useApiData from '../../hooks/useApiData.js';
import { fetchOrders, fetchPlatformHealth } from '../../services/adminService.js';
import { fetchProducts } from '../../services/productService.js';
import { formatCurrency } from '../../utils/formatCurrency.js';

// Taille de l'échantillon lu : le plafond de l'API (limit ≤ 200). Les indicateurs
// le disent explicitement au lieu de prétendre couvrir tout l'historique.
const RECENT_ORDERS = 200;

// Chaque indicateur a sa propre requête : si un service tombe, seul son indicateur
// passe en erreur, les autres restent lisibles.
function indicatorState({ isLoading, error }, render) {
  if (isLoading) return { value: '…', note: 'Chargement' };
  if (error?.status === 403) return { value: '—', note: 'Non autorisé pour votre rôle' };
  if (error) return { value: '—', note: 'Service indisponible', isError: true };
  return render();
}

export default function AdminDashboardPage() {
  const orders = useApiData(({ token, signal }) => fetchOrders({ token, signal, limit: RECENT_ORDERS }));
  const products = useApiData(({ signal }) => fetchProducts({ status: 'active', signal }));
  const health = useApiData(fetchPlatformHealth);

  const orderItems = orders.data?.items ?? [];
  const revenueCents = orderItems
    .filter((order) => !['cancelled', 'payment_failed'].includes(order.status))
    .reduce((sum, order) => sum + order.total_cents, 0);
  const sampleNote = orderItems.length === RECENT_ORDERS
    ? `Sur les ${RECENT_ORDERS} dernières commandes`
    : 'Toutes les commandes enregistrées';

  const services = health.data?.services ?? [];
  const servicesUp = services.filter((service) => service.status === 'up').length;

  const indicators = [
    {
      label: 'Chiffre d’affaires',
      icon: CircleDollarSign,
      ...indicatorState(orders, () => ({
        value: formatCurrency(revenueCents),
        note: `${sampleNote}, hors annulées et refusées`,
      })),
    },
    {
      label: 'Commandes',
      icon: ShoppingCart,
      to: '/admin/commandes',
      ...indicatorState(orders, () => ({ value: String(orderItems.length), note: sampleNote })),
    },
    {
      label: 'Produits actifs',
      icon: Boxes,
      to: '/admin/catalogue',
      ...indicatorState(products, () => ({ value: String(products.data.length), note: 'MongoDB via GraphQL' })),
    },
    {
      label: 'Services opérationnels',
      icon: Activity,
      to: '/admin/observabilite',
      ...indicatorState(health, () => ({
        value: `${servicesUp} / ${services.length}`,
        note: health.data.status === 'ok' ? 'Plateforme saine' : 'Au moins un service en panne',
        isError: health.data.status !== 'ok',
      })),
    },
  ];

  return (
    <>
      <PageIntro
        eyebrow="Administration"
        title="Vue d’ensemble"
        description="Indicateurs calculés en direct à partir des microservices. Un service indisponible est signalé, jamais remplacé par une valeur inventée."
      />
      <section className="indicator-grid">
        {indicators.map(({ label, value, note, icon: Icon, isError, to }) => {
          const content = (
            <>
              <span className="indicator-icon"><Icon size={22} /></span>
              <p>{label}</p>
              <strong>{value}</strong>
              <small>{note}</small>
            </>
          );
          return (
            <article className={`indicator-card ${isError ? 'is-alert' : ''}`} key={label}>
              {to ? <Link className="indicator-link" to={to}>{content}</Link> : content}
            </article>
          );
        })}
      </section>
      <section className="dashboard-panel">
        <div><p className="eyebrow">Temps réel</p><h2>Alertes métier</h2></div>
        <div className="chart-placeholder">
          <span>
            L’alerte temps réel (rupture de stock, entrepôt ≥ 90 %) sera alimentée par l’API d’alertes à l’étape suivante.
            En attendant, la saturation est calculée dans l’onglet <Link to="/admin/logistique">Logistique</Link>.
          </span>
        </div>
      </section>
    </>
  );
}
