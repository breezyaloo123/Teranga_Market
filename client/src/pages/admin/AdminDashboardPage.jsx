import {
  Activity,
  AlertTriangle,
  Boxes,
  CircleDollarSign,
  Receipt,
  RefreshCw,
  ShoppingCart,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import PageIntro from '../../components/common/PageIntro.jsx';
import useApiData from '../../hooks/useApiData.js';
import { fetchOrders, fetchPlatformHealth, fetchStreamingAnalytics } from '../../services/adminService.js';
import { fetchProducts } from '../../services/productService.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import { formatFranceTime } from '../../utils/formatDateTime.js';
import { ORDER_STATUS_LABELS } from './AdminOrdersPage.jsx';

// Taille de l'échantillon lu : le plafond de l'API (limit ≤ 100).
const RECENT_ORDERS = 100;

const STATUS_BAR_TONES = {
  paid: 'is-success',
  delivered: 'is-success',
  preparing: 'is-warn',
  pending: 'is-warn',
  payment_failed: 'is-danger',
  cancelled: 'is-danger',
};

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
  const streaming = useApiData(fetchStreamingAnalytics);

  useEffect(() => {
    const timer = setInterval(streaming.retry, 10000);
    return () => clearInterval(timer);
  }, [streaming.retry]);

  const orderItems = orders.data?.items ?? [];
  const validOrders = useMemo(
    () => orderItems.filter((order) => !['cancelled', 'payment_failed'].includes(order.status)),
    [orderItems]
  );

  const revenueCents = useMemo(
    () => validOrders.reduce((sum, order) => sum + Number(order.total_cents || 0), 0),
    [validOrders]
  );

  const totalDiscountCents = useMemo(
    () => validOrders.reduce((sum, order) => sum + Number(order.discount_cents || 0), 0),
    [validOrders]
  );

  const avgOrderCents = validOrders.length > 0 ? Math.round(revenueCents / validOrders.length) : 0;

  const sampleNote = orderItems.length === RECENT_ORDERS
    ? `Sur les ${RECENT_ORDERS} dernières commandes`
    : 'Commandes enregistrées';

  const services = health.data?.services ?? [];
  const servicesUp = services.filter((service) => service.status === 'up').length;
  const kafkaUp = streaming.data?.kafka?.status === 'up';
  const sparkUp = streaming.data?.spark?.status === 'up';
  const sparkWindows = streaming.data?.streaming?.windows ?? [];
  const sparkAlerts = streaming.data?.streaming?.alerts ?? [];
  const sparkUpdatedAt = streaming.data?.streaming?.updated_at
    ? formatFranceTime(streaming.data.streaming.updated_at)
    : null;

  // Timeline du graphique CA : priorité aux fenêtres Spark Streaming si disponibles, sinon agrégation par date.
  const chartPoints = useMemo(() => {
    if (sparkWindows.length > 0) {
      return [...sparkWindows]
        .slice(0, 8)
        .reverse()
        .map((w) => ({
          key: `${w.window_start}-${w.window_end}`,
          label: w.window_start ? formatFranceTime(w.window_start, { hour: '2-digit', minute: '2-digit' }) : '—',
          caCents: Math.round(Number(w.ca_total_euros || 0) * 100),
          count: Number(w.nombre_commandes || 0),
          source: 'spark',
        }));
    }

    const grouped = new Map();
    for (const order of validOrders) {
      const dateKey = String(order.order_date || order.created_at || '').slice(0, 10) || '—';
      const entry = grouped.get(dateKey) || { key: dateKey, caCents: 0, count: 0 };
      entry.caCents += Number(order.total_cents || 0);
      entry.count += 1;
      grouped.set(dateKey, entry);
    }

    return [...grouped.values()]
      .sort((a, b) => a.key.localeCompare(b.key))
      .slice(-8)
      .map((entry) => ({
        ...entry,
        label: entry.key.length === 10 ? `${entry.key.slice(8, 10)}/${entry.key.slice(5, 7)}` : entry.key,
        source: 'orders',
      }));
  }, [sparkWindows, validOrders]);

  const maxCaCents = Math.max(1, ...chartPoints.map((p) => p.caCents));

  // Répartition des commandes par statut (comme sur la vue analytique).
  const statusBreakdown = useMemo(() => {
    const counts = new Map();
    for (const order of orderItems) {
      const key = order.status || 'unknown';
      const cur = counts.get(key) || { status: key, count: 0, revenueCents: 0 };
      cur.count += 1;
      cur.revenueCents += Number(order.total_cents || 0);
      counts.set(key, cur);
    }
    return [...counts.values()].sort((a, b) => b.count - a.count);
  }, [orderItems]);

  const totalOrdersCount = Math.max(1, orderItems.length);

  const indicators = [
    {
      label: 'Chiffre d’affaires',
      icon: TrendingUp,
      ...indicatorState(orders, () => ({
        value: formatCurrency(revenueCents),
        note: totalDiscountCents > 0
          ? `${sampleNote} · remises ${formatCurrency(totalDiscountCents)}`
          : `${sampleNote}, hors annulées/refusées`,
      })),
    },
    {
      label: 'Commandes totales',
      icon: ShoppingCart,
      to: '/admin/commandes',
      ...indicatorState(orders, () => ({ value: String(orderItems.length), note: sampleNote })),
    },
    {
      label: 'Panier moyen',
      icon: Receipt,
      ...indicatorState(orders, () => ({
        value: formatCurrency(avgOrderCents),
        note: validOrders.length ? `Sur ${validOrders.length} commande(s) valide(s)` : 'Aucune commande valide',
      })),
    },
    {
      label: 'Alertes VIP (> 500 €)',
      icon: AlertTriangle,
      ...indicatorState(streaming, () => ({
        value: String(sparkAlerts.length),
        note: sparkUp ? 'Détection Spark Streaming' : 'Spark hors ligne',
        isAlert: sparkAlerts.length > 0,
      })),
    },
    {
      label: 'Produits actifs',
      icon: Boxes,
      to: '/admin/catalogue',
      ...indicatorState(products, () => ({ value: String(products.data.length), note: 'MongoDB via GraphQL' })),
    },
    {
      label: 'Plateforme & Streaming',
      icon: Activity,
      to: '/admin/observabilite',
      ...indicatorState(health, () => ({
        value: `${servicesUp} / ${services.length}`,
        note: `Kafka ${kafkaUp ? 'OK' : 'KO'} · Spark ${sparkUp ? 'OK' : 'KO'}`,
        isError: health.data.status !== 'ok' || !kafkaUp || !sparkUp,
      })),
    },
  ];

  return (
    <>
      <PageIntro
        eyebrow="Administration"
        title="Vue d’ensemble"
        description="Indicateurs calculés en direct à partir des microservices, de Kafka et de Spark Streaming."
      />

      <section className="indicator-grid" aria-label="Indicateurs clés">
        {indicators.map(({ label, value, note, icon: Icon, isError, isAlert, to }) => {
          const content = (
            <>
              <span className="indicator-icon"><Icon size={22} /></span>
              <p>{label}</p>
              <strong>{value}</strong>
              <small>{note}</small>
            </>
          );
          return (
            <article className={`indicator-card ${isError || isAlert ? 'is-alert' : ''}`} key={label}>
              {to ? <Link className="indicator-link" to={to}>{content}</Link> : content}
            </article>
          );
        })}
      </section>

      {/* Graphiques repris du dashboard analytique : évolution CA + répartition par statut */}
      <div className="dashboard-charts-grid">
        <section className="dashboard-panel" aria-label="Évolution du chiffre d'affaires">
          <div className="health-head">
            <div>
              <p className="eyebrow">{sparkWindows.length > 0 ? 'Spark Streaming (1 min)' : 'Historique commandes'}</p>
              <h2>Évolution du Chiffre d’Affaires</h2>
            </div>
            <CircleDollarSign size={20} className="chart-head-icon" aria-hidden="true" />
          </div>

          {chartPoints.length === 0 ? (
            <div className="chart-empty">Aucune donnée de commande pour le moment.</div>
          ) : (
            <div className="chart-bars">
              {chartPoints.map((point) => {
                const pct = Math.max(10, Math.round((point.caCents / maxCaCents) * 100));
                return (
                  <div
                    key={point.key}
                    className="chart-col"
                    title={`${point.label} · ${point.count} commande(s) · ${formatCurrency(point.caCents)}`}
                  >
                    <span className="chart-val">{formatCurrency(point.caCents)}</span>
                    <div className="chart-bar" style={{ height: `${pct}%` }} />
                    <span className="chart-label">{point.label}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="dashboard-panel" aria-label="Répartition par statut">
          <div className="health-head">
            <div>
              <p className="eyebrow">Commandes</p>
              <h2>Répartition par statut</h2>
            </div>
          </div>

          {statusBreakdown.length === 0 ? (
            <div className="chart-empty">Aucune commande enregistrée.</div>
          ) : (
            <div className="status-bars-list">
              {statusBreakdown.map((row) => {
                const pct = Math.round((row.count / totalOrdersCount) * 100);
                const tone = STATUS_BAR_TONES[row.status] || '';
                return (
                  <div key={row.status}>
                    <div className="status-bar-head">
                      <strong>{ORDER_STATUS_LABELS[row.status] || row.status}</strong>
                      <span>
                        {row.count} ({pct} %) · {formatCurrency(row.revenueCents)}
                      </span>
                    </div>
                    <div className="progress-track">
                      <div className={`progress-fill ${tone}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Panneau Temps réel Kafka / Spark + Alertes commandes > 500 € */}
      <div className="dashboard-charts-grid">
        <section className="dashboard-panel">
          <div className="health-head">
            <div>
              <p className="eyebrow">Temps réel (Kafka → Spark)</p>
              <h2>Flux &amp; Fenêtres glissantes</h2>
            </div>
            <div className="dashboard-refresh-actions">
              {sparkUpdatedAt && <small>Maj : {sparkUpdatedAt}</small>}
              <button className="button button-outline button-sm" type="button" onClick={streaming.retry} disabled={streaming.isLoading}>
                <RefreshCw size={15} aria-hidden="true" /> Actualiser
              </button>
            </div>
          </div>

          <ul className="health-list dashboard-stream-status">
            <li>
              <Zap size={18} aria-hidden="true" />
              <strong>Kafka · {streaming.data?.kafka?.topic || 'market.orders'}</strong>
              <span className={`admin-status-badge ${kafkaUp ? 'is-active' : 'is-inactive'}`}>
                {streaming.isLoading && !streaming.data ? 'Vérification…' : kafkaUp ? 'Connecté' : 'Hors ligne'}
              </span>
              <small>{streaming.data?.kafka?.broker || 'localhost:9092'}</small>
            </li>
            <li>
              <Activity size={18} aria-hidden="true" />
              <strong>Spark · {streaming.data?.spark?.app_name || 'Streaming Analytics'}</strong>
              <span className={`admin-status-badge ${sparkUp ? 'is-active' : 'is-inactive'}`}>
                {streaming.isLoading && !streaming.data ? 'Vérification…' : sparkUp ? 'Actif' : 'Hors ligne'}
              </span>
              <small>{sparkWindows.length} fenêtre(s)</small>
            </li>
          </ul>

          {streaming.error ? (
            <p className="form-message form-message-error" role="alert">{streaming.error.message}</p>
          ) : sparkWindows.length === 0 ? (
            <p className="muted">Aucune fenêtre active émise pour l’instant. Le graphique CA ci-dessus utilise les commandes PostgreSQL.</p>
          ) : (
            <div className="admin-products-panel admin-windows">
              <div className="admin-products-header" aria-hidden="true">
                <span>Fenêtre (1 min)</span>
                <span>Cmds</span>
                <span>CA</span>
                <span>Panier moy.</span>
              </div>
              <div className="admin-products-list">
                {sparkWindows.slice(0, 5).map((w) => {
                  const start = w.window_start ? formatFranceTime(w.window_start) : '—';
                  const end = w.window_end ? formatFranceTime(w.window_end) : '—';
                  return (
                    <article className="admin-products-row" key={`${w.window_start}-${w.window_end}`}>
                      <div className="admin-product-field" data-label="Fenêtre">
                        <strong>{start} → {end}</strong>
                      </div>
                      <div className="admin-product-field" data-label="Cmds">
                        <span>{w.nombre_commandes}</span>
                      </div>
                      <div className="admin-product-field" data-label="CA">
                        <strong>{formatCurrency(Math.round((w.ca_total_euros || 0) * 100))}</strong>
                      </div>
                      <div className="admin-product-field" data-label="Panier moy.">
                        <span>{formatCurrency(Math.round((w.panier_moyen_euros || 0) * 100))}</span>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        <section className="dashboard-panel">
          <div className="health-head">
            <div>
              <p className="eyebrow">Spark Alerts</p>
              <h2>Alertes commandes (&gt; 500 €)</h2>
            </div>
            <AlertTriangle size={20} color="#c0533f" aria-hidden="true" />
          </div>

          {sparkAlerts.length === 0 ? (
            <div className="chart-empty">Aucune commande supérieure à 500 € détectée pour le moment.</div>
          ) : (
            <ul className="health-list">
              {sparkAlerts.slice(0, 6).map((a) => (
                <li key={a.order_id}>
                  <AlertTriangle size={18} color="#c0533f" aria-hidden="true" />
                  <strong>{a.order_id} · {a.customer_id}</strong>
                  <span className="admin-status-badge is-inactive">
                    {formatCurrency(Math.round((a.montant_euros || 0) * 100))}
                  </span>
                  <small>{a.payment_type}</small>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
