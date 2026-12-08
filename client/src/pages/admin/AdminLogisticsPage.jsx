import { AlertTriangle, Warehouse } from 'lucide-react';
import { useMemo } from 'react';
import EmptyState from '../../components/common/EmptyState.jsx';
import LoadingState from '../../components/common/LoadingState.jsx';
import PageIntro from '../../components/common/PageIntro.jsx';
import useApiData from '../../hooks/useApiData.js';
import { fetchLogistics } from '../../services/adminService.js';

// Seuil métier de l'énoncé : un entrepôt rempli à 90 % ou plus est « proche de la saturation ».
export const SATURATION_THRESHOLD = 0.9;

const percentFormatter = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 1 });
const numberFormatter = new Intl.NumberFormat('fr-FR');

export default function AdminLogisticsPage() {
  const { data, isLoading, error, retry } = useApiData(fetchLogistics);

  // Le taux de remplissage est calculé ici à partir des quantités réelles :
  // somme des quantity_on_hand de l'entrepôt ÷ capacity_units.
  const warehouses = useMemo(() => {
    if (!data) return [];
    return data.warehouses.map((warehouse) => {
      const lines = data.stocks.filter((stock) => stock.warehouse_id === warehouse.warehouse_id);
      const unitsOnHand = lines.reduce((sum, stock) => sum + stock.quantity_on_hand, 0);
      const fillRate = unitsOnHand / warehouse.capacity_units;
      return { ...warehouse, unitsOnHand, fillRate, productCount: lines.length };
    });
  }, [data]);

  const stocks = useMemo(() => (data?.stocks ?? []).map((stock) => ({
    ...stock,
    available: stock.quantity_on_hand - stock.quantity_reserved,
  })), [data]);

  const outOfStockCount = stocks.filter((stock) => stock.available <= 0).length;
  const saturatedCount = warehouses.filter((warehouse) => warehouse.fillRate >= SATURATION_THRESHOLD).length;

  return (
    <>
      <PageIntro
        eyebrow="Logistique"
        title="Entrepôts et stocks"
        description="Capacités et quantités lues dans PostgreSQL (schéma inventory). Le remplissage est calculé à partir des quantités réelles."
      />

      {isLoading ? (
        <LoadingState message="Chargement des entrepôts et des stocks…" />
      ) : error ? (
        <EmptyState className="error-state" title="Données logistiques indisponibles" description={error.message}>
          <button className="button button-primary" type="button" onClick={retry}>Réessayer</button>
        </EmptyState>
      ) : warehouses.length === 0 ? (
        <EmptyState
          title="Aucun entrepôt enregistré"
          description="Le Product Service répond, mais la table inventory.warehouses est vide. Aucun entrepôt ni aucune quantité n’est inventé : les données [DÉMO] d’inventaire doivent d’abord être chargées."
        />
      ) : (
        <>
          <section className="indicator-grid" aria-label="Synthèse logistique">
            <article className="indicator-card">
              <span className="indicator-icon"><Warehouse size={22} /></span>
              <p>Entrepôts</p>
              <strong>{warehouses.length}</strong>
              <small>{numberFormatter.format(stocks.length)} lignes de stock</small>
            </article>
            <article className={`indicator-card ${saturatedCount > 0 ? 'is-alert' : ''}`}>
              <span className="indicator-icon"><AlertTriangle size={22} /></span>
              <p>Saturation proche</p>
              <strong>{saturatedCount}</strong>
              <small>Entrepôts ≥ {percentFormatter.format(SATURATION_THRESHOLD)}</small>
            </article>
            <article className={`indicator-card ${outOfStockCount > 0 ? 'is-alert' : ''}`}>
              <span className="indicator-icon"><AlertTriangle size={22} /></span>
              <p>Ruptures</p>
              <strong>{outOfStockCount}</strong>
              <small>Produits sans stock disponible</small>
            </article>
          </section>

          <section className="dashboard-panel" aria-label="Remplissage des entrepôts">
            <div><p className="eyebrow">Capacité</p><h2>Remplissage des entrepôts</h2></div>
            <ul className="fill-list">
              {warehouses.map((warehouse) => {
                const isSaturated = warehouse.fillRate >= SATURATION_THRESHOLD;
                return (
                  <li key={warehouse.warehouse_id} className={isSaturated ? 'is-saturated' : ''}>
                    <div className="fill-list-head">
                      <strong>{warehouse.name}</strong>
                      <span>{warehouse.city} · {warehouse.warehouse_id}</span>
                    </div>
                    <div
                      className="fill-bar"
                      role="meter"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(warehouse.fillRate * 100)}
                      aria-label={`Remplissage de ${warehouse.name}`}
                    >
                      <span style={{ width: `${Math.min(warehouse.fillRate, 1) * 100}%` }} />
                    </div>
                    <div className="fill-list-meta">
                      <span>
                        {numberFormatter.format(warehouse.unitsOnHand)} / {numberFormatter.format(warehouse.capacity_units)} unités
                        · <strong>{percentFormatter.format(warehouse.fillRate)}</strong>
                      </span>
                      {isSaturated && <span className="admin-status-badge is-inactive">Saturation proche</span>}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {stocks.length === 0 ? (
            <EmptyState
              title="Aucune ligne de stock"
              description="Les entrepôts existent, mais la table inventory.stock est vide."
            />
          ) : (
            <section className="admin-products-panel admin-stocks" aria-label="Stock par produit et entrepôt">
              <div className="admin-products-header" aria-hidden="true">
                <span>Produit</span>
                <span>Entrepôt</span>
                <span>En stock</span>
                <span>Réservé</span>
                <span>Disponible</span>
              </div>
              <div className="admin-products-list">
                {stocks.map((stock) => (
                  <article className="admin-products-row" key={`${stock.product_id}-${stock.warehouse_id}`}>
                    <div className="admin-product-field admin-product-reference" data-label="Produit">
                      <strong>#{stock.product_id}</strong>
                    </div>
                    <div className="admin-product-field" data-label="Entrepôt">
                      <span>{stock.warehouse_id}</span>
                    </div>
                    <div className="admin-product-field" data-label="En stock">
                      <span>{numberFormatter.format(stock.quantity_on_hand)}</span>
                    </div>
                    <div className="admin-product-field" data-label="Réservé">
                      <span>{numberFormatter.format(stock.quantity_reserved)}</span>
                    </div>
                    <div className="admin-product-field" data-label="Disponible">
                      {stock.available <= 0
                        ? <span className="admin-status-badge is-inactive">Rupture</span>
                        : <strong>{numberFormatter.format(stock.available)}</strong>}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </>
  );
}
