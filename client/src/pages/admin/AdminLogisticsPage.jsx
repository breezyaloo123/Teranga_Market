import { AlertTriangle, Check, Pencil, Warehouse, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import EmptyState from '../../components/common/EmptyState.jsx';
import LoadingState from '../../components/common/LoadingState.jsx';
import PageIntro from '../../components/common/PageIntro.jsx';
import useApiData from '../../hooks/useApiData.js';
import useAuth from '../../hooks/useAuth.js';
import { fetchLogistics, updateProductStock } from '../../services/adminService.js';
import { hasAnyRole } from '../../utils/roles.js';

// Seuil métier de l'énoncé : un entrepôt rempli à 90 % ou plus est « proche de la saturation ».
export const SATURATION_THRESHOLD = 0.9;

const percentFormatter = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 1 });
const numberFormatter = new Intl.NumberFormat('fr-FR');

export default function AdminLogisticsPage() {
  const { data, isLoading, error, retry } = useApiData(fetchLogistics);
  const { accessToken, user } = useAuth();
  const canEditStock = hasAnyRole(user, ['admin', 'logistics']);
  const [editingKey, setEditingKey] = useState(null);
  const [qtyInput, setQtyInput] = useState('');
  const [savingKey, setSavingKey] = useState(null);
  const [stockNotice, setStockNotice] = useState('');
  const [stockError, setStockError] = useState('');

  const startEdit = (stock) => {
    setStockNotice('');
    setStockError('');
    setEditingKey(`${stock.product_id}-${stock.warehouse_id}`);
    setQtyInput(String(stock.quantity_on_hand));
  };

  const handleSaveStock = async (stock) => {
    const key = `${stock.product_id}-${stock.warehouse_id}`;
    const parsed = Number(qtyInput);
    if (!Number.isInteger(parsed) || parsed < 0) {
      setStockError('La quantité en stock doit être un entier positif ou nul.');
      return;
    }
    setStockError('');
    setStockNotice('');
    setSavingKey(key);
    try {
      await updateProductStock({
        token: accessToken,
        productId: stock.product_id,
        warehouseId: stock.warehouse_id,
        quantityOnHand: parsed,
      });
      setEditingKey(null);
      setStockNotice(`Stock du produit #${stock.product_id} (${stock.warehouse_id}) mis à jour à ${parsed} unité(s).`);
      retry();
    } catch (err) {
      setStockError(err.code === 'forbidden'
        ? 'Votre rôle ne permet pas de modifier le stock (admin ou logistics requis).'
        : err.message);
    } finally {
      setSavingKey(null);
    }
  };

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
      >
        {!canEditStock && <span className="admin-readonly-badge">Lecture seule pour votre rôle</span>}
      </PageIntro>

      {stockNotice && <p className="form-message form-message-success" role="status">{stockNotice}</p>}
      {stockError && <p className="form-message form-message-error" role="alert">{stockError}</p>}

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
            <section className={`admin-products-panel admin-stocks${canEditStock ? ' has-actions' : ''}`} aria-label="Stock par produit et entrepôt">
              <div className="admin-products-header" aria-hidden="true">
                <span>Produit</span>
                <span>Entrepôt</span>
                <span>En stock</span>
                <span>Réservé</span>
                <span>Disponible</span>
                {canEditStock && <span>Actions</span>}
              </div>
              <div className="admin-products-list">
                {stocks.map((stock) => {
                  const rowKey = `${stock.product_id}-${stock.warehouse_id}`;
                  const isEditing = editingKey === rowKey;
                  const isSaving = savingKey === rowKey;
                  return (
                    <article className="admin-products-row" key={rowKey}>
                      <div className="admin-product-field admin-product-reference" data-label="Produit">
                        <strong>#{stock.product_id}</strong>
                      </div>
                      <div className="admin-product-field" data-label="Entrepôt">
                        <span>{stock.warehouse_id}</span>
                      </div>
                      <div className="admin-product-field" data-label="En stock">
                        {isEditing ? (
                          <input
                            className="admin-stock-input"
                            type="number"
                            min={stock.quantity_reserved}
                            step="1"
                            value={qtyInput}
                            onChange={(e) => setQtyInput(e.target.value)}
                            aria-label={`Nouvelle quantité en stock pour #${stock.product_id}`}
                          />
                        ) : (
                          <span>{numberFormatter.format(stock.quantity_on_hand)}</span>
                        )}
                      </div>
                      <div className="admin-product-field" data-label="Réservé">
                        <span>{numberFormatter.format(stock.quantity_reserved)}</span>
                      </div>
                      <div className="admin-product-field" data-label="Disponible">
                        {stock.available <= 0
                          ? <span className="admin-status-badge is-inactive">Rupture</span>
                          : <strong>{numberFormatter.format(stock.available)}</strong>}
                      </div>
                      {canEditStock && (
                        <div className="admin-product-field admin-row-actions" data-label="Actions">
                          {isEditing ? (
                            <>
                              <button
                                className="admin-row-action"
                                type="button"
                                onClick={() => handleSaveStock(stock)}
                                disabled={isSaving}
                              >
                                <Check size={15} aria-hidden="true" /> {isSaving ? '…' : 'Enregistrer'}
                              </button>
                              <button
                                className="admin-row-action"
                                type="button"
                                onClick={() => { setEditingKey(null); setStockError(''); }}
                                disabled={isSaving}
                              >
                                <X size={15} aria-hidden="true" /> Annuler
                              </button>
                            </>
                          ) : (
                            <button
                              className="admin-row-action"
                              type="button"
                              onClick={() => startEdit(stock)}
                              disabled={savingKey !== null}
                            >
                              <Pencil size={15} aria-hidden="true" /> Modifier
                            </button>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </>
  );
}
