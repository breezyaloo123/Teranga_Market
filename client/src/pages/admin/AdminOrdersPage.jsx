import { CalendarDays, ChevronLeft, ChevronRight, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import EmptyState from '../../components/common/EmptyState.jsx';
import LoadingState from '../../components/common/LoadingState.jsx';
import PageIntro from '../../components/common/PageIntro.jsx';
import useApiData from '../../hooks/useApiData.js';
import { fetchOrders, ORDER_STATUSES } from '../../services/adminService.js';
import { formatCurrency } from '../../utils/formatCurrency.js';

const PAGE_SIZE = 20;

export const ORDER_STATUS_LABELS = {
  pending: 'En attente',
  paid: 'Payée',
  preparing: 'En préparation',
  payment_failed: 'Paiement refusé',
  delivered: 'Livrée',
  cancelled: 'Annulée',
};

const STATUS_TONES = {
  paid: 'is-active',
  delivered: 'is-active',
  payment_failed: 'is-inactive',
  cancelled: 'is-inactive',
};

function formatDate(value) {
  if (!value) return '—';
  // order_date est une date « aaaa-mm-jj » sans fuseau : on l'affiche telle quelle, à la française.
  const [year, month, day] = value.slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
}

export default function AdminOrdersPage() {
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [offset, setOffset] = useState(0);

  // Les filtres sont envoyés au serveur (Order Service) : on ne filtre pas en mémoire,
  // car la table peut contenir bien plus de commandes que ce qu'on affiche.
  const { data, isLoading, error, retry } = useApiData(
    ({ token, signal }) => fetchOrders({ token, signal, status, from, to, limit: PAGE_SIZE, offset }),
    [status, from, to, offset]
  );

  // Changer un filtre ramène toujours à la première page.
  const updateFilter = (setter) => (event) => {
    setter(event.target.value);
    setOffset(0);
  };

  const resetFilters = () => {
    setStatus('');
    setFrom('');
    setTo('');
    setOffset(0);
  };

  const orders = data?.items ?? [];
  const hasFilters = Boolean(status || from || to);
  const invalidRange = from && to && from > to;
  // L'API ne renvoie pas de total : s'il y a exactement PAGE_SIZE lignes, une page suivante peut exister.
  const hasNextPage = orders.length === PAGE_SIZE;
  const pageNumber = Math.floor(offset / PAGE_SIZE) + 1;

  return (
    <>
      <PageIntro
        eyebrow="Ventes"
        title="Commandes"
        description="Commandes enregistrées dans PostgreSQL (schéma orders), lues via l’API Gateway avec votre jeton."
      />

      <section className="admin-products-toolbar admin-orders-toolbar" aria-label="Filtres des commandes">
        <label className="admin-products-filter">
          <SlidersHorizontal size={18} aria-hidden="true" />
          <span className="sr-only">Filtrer par statut</span>
          <select value={status} onChange={updateFilter(setStatus)}>
            <option value="">Tous les statuts</option>
            {ORDER_STATUSES.map((value) => (
              <option key={value} value={value}>{ORDER_STATUS_LABELS[value]}</option>
            ))}
          </select>
        </label>
        <label className="admin-products-filter">
          <CalendarDays size={18} aria-hidden="true" />
          <span className="admin-filter-label">Du</span>
          <input type="date" value={from} max={to || undefined} onChange={updateFilter(setFrom)} />
        </label>
        <label className="admin-products-filter">
          <CalendarDays size={18} aria-hidden="true" />
          <span className="admin-filter-label">Au</span>
          <input type="date" value={to} min={from || undefined} onChange={updateFilter(setTo)} />
        </label>
      </section>

      {invalidRange && (
        <p className="form-message form-message-error">La date de début est postérieure à la date de fin.</p>
      )}

      {isLoading ? (
        <LoadingState message="Chargement des commandes…" />
      ) : error ? (
        <EmptyState
          className="error-state"
          title={error.status === 403 ? 'Accès refusé' : 'Commandes indisponibles'}
          description={error.status === 403
            ? 'Votre rôle ne permet pas de consulter les commandes.'
            : error.message}
        >
          {error.status !== 403 && (
            <button className="button button-primary" type="button" onClick={retry}>Réessayer</button>
          )}
        </EmptyState>
      ) : orders.length === 0 ? (
        <EmptyState
          title={offset > 0 ? 'Fin de la liste' : 'Aucune commande'}
          description={hasFilters
            ? 'Aucune commande ne correspond à ces filtres.'
            : 'L’Order Service répond, mais aucune commande n’est encore enregistrée.'}
        >
          {offset > 0 && (
            <button className="button button-outline" type="button" onClick={() => setOffset(0)}>Revenir au début</button>
          )}
          {hasFilters && (
            <button className="button button-primary" type="button" onClick={resetFilters}>Réinitialiser les filtres</button>
          )}
        </EmptyState>
      ) : (
        <>
          <div className="admin-products-summary" aria-live="polite">
            <p>
              Page <strong>{pageNumber}</strong> · commandes {offset + 1} à {offset + orders.length}
            </p>
            {hasFilters && <button type="button" onClick={resetFilters}>Réinitialiser les filtres</button>}
          </div>

          <section className="admin-products-panel admin-orders" aria-label="Liste des commandes">
            <div className="admin-products-header" aria-hidden="true">
              <span>Commande</span>
              <span>Date</span>
              <span>Client</span>
              <span>Canal</span>
              <span>Paiement</span>
              <span>Statut</span>
              <span>Total</span>
            </div>

            <div className="admin-products-list">
              {orders.map((order) => (
                <article className="admin-products-row" key={order.order_id}>
                  <div className="admin-product-field admin-product-reference" data-label="Commande">
                    <strong>{order.order_id}</strong>
                  </div>
                  <div className="admin-product-field" data-label="Date">
                    <span>{formatDate(order.order_date)}</span>
                  </div>
                  <div className="admin-product-field" data-label="Client">
                    {/* Identifiant technique tronqué : on évite d'exposer plus que nécessaire (RGPD). */}
                    <span className="admin-mono" title={order.customer_id}>{order.customer_id?.slice(0, 8)}…</span>
                  </div>
                  <div className="admin-product-field" data-label="Canal">
                    <span>{order.channel_id} · {order.store_id}</span>
                  </div>
                  <div className="admin-product-field" data-label="Paiement">
                    <span>{order.payment_type}</span>
                  </div>
                  <div className="admin-product-field" data-label="Statut">
                    <span className={`admin-status-badge ${STATUS_TONES[order.status] || 'is-unknown'}`}>
                      {ORDER_STATUS_LABELS[order.status] || order.status}
                    </span>
                  </div>
                  <div className="admin-product-field admin-product-price" data-label="Total">
                    <strong>{formatCurrency(order.total_cents)}</strong>
                    {order.discount_cents > 0 && (
                      <span className="admin-field-muted">Remise {formatCurrency(order.discount_cents)}</span>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </section>
        </>
      )}

      {!error && (offset > 0 || hasNextPage) && (
        <nav className="admin-pagination" aria-label="Pagination des commandes">
          <button
            className="button button-outline"
            type="button"
            disabled={offset === 0 || isLoading}
            onClick={() => setOffset((value) => Math.max(0, value - PAGE_SIZE))}
          >
            <ChevronLeft size={18} aria-hidden="true" /> Précédente
          </button>
          <button
            className="button button-outline"
            type="button"
            disabled={!hasNextPage || isLoading}
            onClick={() => setOffset((value) => value + PAGE_SIZE)}
          >
            Suivante <ChevronRight size={18} aria-hidden="true" />
          </button>
        </nav>
      )}
    </>
  );
}
