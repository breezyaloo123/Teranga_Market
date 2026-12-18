import { Flame, Pencil, Plus, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import EmptyState from '../../components/common/EmptyState.jsx';
import LoadingState from '../../components/common/LoadingState.jsx';
import PageIntro from '../../components/common/PageIntro.jsx';
import ProductForm from '../../components/admin/ProductForm.jsx';
import useAuth from '../../hooks/useAuth.js';
import useBlackFriday, { computeProductBlackFriday } from '../../hooks/useBlackFriday.js';
import { configureBlackFriday } from '../../services/adminService.js';
import { deleteProduct } from '../../services/productService.js';
import { hasAnyRole } from '../../utils/roles.js';
import useProducts from '../../hooks/useProducts.js';
import { formatCurrency } from '../../utils/formatCurrency.js';

// Mêmes rôles que le resolver GraphQL (requireCatalogWriter) : l'interface masque les boutons,
// mais c'est le serveur qui refuse réellement une écriture non autorisée.
const CATALOG_WRITERS = ['admin', 'catalog_manager'];

const attributeLabels = {
  couleur: 'Couleur',
  vitesse: 'Vitesse',
  electrique: 'Électrique',
};

function getStatusLabel(status) {
  if (status === 'active') return 'Actif';
  if (status === 'inactive') return 'Inactif';
  return status || 'Non renseigné';
}

function getStatusClassName(status) {
  if (status === 'active') return 'is-active';
  if (status === 'inactive') return 'is-inactive';
  return 'is-unknown';
}

function getProductAttributes(attributes = {}) {
  return Object.entries(attributes)
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .map(([key, value]) => ({
      key,
      label: attributeLabels[key] || key,
      value: key === 'electrique'
        ? (value ? 'Oui' : 'Non')
        : key === 'vitesse'
          ? `${value} km/h`
          : String(value),
    }));
}

export default function AdminProductsPage() {
  const { products, isLoading, error, retry } = useProducts({ status: null });
  const { active: bfActive, campaign, refresh: refreshBlackFriday } = useBlackFriday();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const { accessToken, user } = useAuth();
  const canWrite = hasAnyRole(user, CATALOG_WRITERS);
  const canReadLogistics = hasAnyRole(user, ['admin', 'analyst', 'logistics']);
  // null = pas de formulaire ; 'new' = création ; un objet produit = modification.
  const [editing, setEditing] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [actionError, setDeleteError] = useState('');
  const [notice, setNotice] = useState('');
  const [bfForm, setBfForm] = useState({
    promo_id: 'BF2026',
    promo_type: 'PCT_OFF',
    discount_value: '30',
    start_date: new Date().toISOString().slice(0, 10),
    end_date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
  });
  const [bfSaving, setBfSaving] = useState(false);
  const [bfError, setBfError] = useState('');

  useEffect(() => {
    if (campaign) {
      setBfForm({
        promo_id: campaign.promo_id || 'BF2026',
        promo_type: campaign.promo_type || 'PCT_OFF',
        discount_value: String(campaign.discount_value ?? 30),
        start_date: campaign.start_date || new Date().toISOString().slice(0, 10),
        end_date: campaign.end_date || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
      });
    }
  }, [campaign]);

  const handleToggleBlackFriday = async (activate) => {
    setBfError('');
    setNotice('');
    setBfSaving(true);
    try {
      const payload = activate
        ? {
            active: true,
            promo_id: bfForm.promo_id.trim() || 'BF2026',
            promo_type: bfForm.promo_type,
            discount_value: Number(bfForm.discount_value || 0),
            start_date: bfForm.start_date,
            end_date: bfForm.end_date,
          }
        : { active: false };
      await configureBlackFriday({ token: accessToken, payload });
      setNotice(
        activate
          ? `Campagne Black Friday ${payload.promo_id} activée dans PostgreSQL et MongoDB.`
          : 'Campagne Black Friday désactivée dans PostgreSQL et MongoDB.'
      );
      refreshBlackFriday();
      retry();
    } catch (err) {
      setBfError(err.message);
    } finally {
      setBfSaving(false);
    }
  };

  const handleSaved = (saved, isEdit) => {
    setEditing(null);
    setNotice(`Produit #${saved.product_id} ${isEdit ? 'modifié' : 'créé'} dans MongoDB.`);
    retry(); // on relit le catalogue depuis le serveur au lieu de bricoler la liste locale
  };

  const openForm = (target) => {
    setNotice('');
    setDeleteError('');
    setConfirmDeleteId(null);
    setEditing(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteProduct = async (product) => {
    setDeleteError('');
    setNotice('');
    setDeletingId(product.product_id);
    try {
      await deleteProduct(product.product_id, { token: accessToken });
      setConfirmDeleteId(null);
      setNotice(`Produit #${product.product_id} (${product.name}) supprimé de MongoDB.`);
      retry();
    } catch (err) {
      setDeleteError(err.code === 'FORBIDDEN'
        ? 'Votre rôle ne permet pas de supprimer un produit (admin ou catalog_manager requis).'
        : err.message);
    } finally {
      setDeletingId(null);
    }
  };

  const statuses = useMemo(
    () => [...new Set(products.map((product) => product.status).filter(Boolean))],
    [products]
  );

  const filteredProducts = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase('fr');

    return products
      .filter((product) => {
        const searchableText = [product.product_id, product.name, product.category, product.status]
          .filter((value) => value !== null && value !== undefined)
          .join(' ')
          .toLocaleLowerCase('fr');
        const matchesSearch = !normalizedSearch || searchableText.includes(normalizedSearch);
        const matchesStatus = statusFilter === 'all' || product.status === statusFilter;

        return matchesSearch && matchesStatus;
      })
      .sort((first, second) => first.product_id - second.product_id);
  }, [products, search, statusFilter]);

  const resetFilters = () => {
    setSearch('');
    setStatusFilter('all');
  };

  const hasFilters = search.trim() !== '' || statusFilter !== 'all';

  return (
    <>
      <PageIntro
        eyebrow="Catalogue"
        title="Catalogue produits"
        description="Produits enregistrés dans MongoDB, lus et modifiés via GraphQL (mutations createProduct et updateProduct)."
      >
        {canWrite ? (
          <button className="button button-primary" type="button" onClick={() => openForm('new')} disabled={editing !== null}>
            <Plus size={18} aria-hidden="true" /> Nouveau produit
          </button>
        ) : (
          <span className="admin-readonly-badge">Lecture seule pour votre rôle</span>
        )}
      </PageIntro>

      {notice && <p className="form-message form-message-success" role="status">{notice}</p>}
      {actionError && <p className="form-message form-message-error" role="alert">{actionError}</p>}

      {canWrite && (
        <section className="dashboard-panel bf-admin-panel" aria-label="Gestion campagne Black Friday">
          <div className="health-head">
            <div>
              <p className="eyebrow">PostgreSQL (orders.promotions) + MongoDB (catalog)</p>
              <h2><Flame size={19} aria-hidden="true" /> Campagne Black Friday</h2>
            </div>
            <span className={`admin-status-badge ${bfActive ? 'is-active' : 'is-unknown'}`}>
              {bfActive ? `Active · ${campaign?.promo_id}` : 'Inactive'}
            </span>
          </div>

          <div className="product-form-grid">
            <label>
              <span>Code promo</span>
              <input
                value={bfForm.promo_id}
                onChange={(e) => setBfForm((prev) => ({ ...prev, promo_id: e.target.value.toUpperCase() }))}
                placeholder="BF2026"
              />
            </label>
            <label>
              <span>Type</span>
              <select
                value={bfForm.promo_type}
                onChange={(e) => setBfForm((prev) => ({ ...prev, promo_type: e.target.value }))}
              >
                <option value="PCT_OFF">Pourcentage (%)</option>
                <option value="FLAT_OFF">Montant fixe (€)</option>
                <option value="BOGO">1 acheté = 1 offert</option>
              </select>
            </label>
            <label>
              <span>Valeur ({bfForm.promo_type === 'PCT_OFF' ? '%' : '€'})</span>
              <input
                type="number"
                min="0"
                max={bfForm.promo_type === 'PCT_OFF' ? '90' : '500'}
                step="1"
                value={bfForm.discount_value}
                onChange={(e) => setBfForm((prev) => ({ ...prev, discount_value: e.target.value }))}
              />
            </label>
            <label>
              <span>Fin de campagne</span>
              <input
                type="date"
                value={bfForm.end_date}
                onChange={(e) => setBfForm((prev) => ({ ...prev, end_date: e.target.value }))}
              />
            </label>
          </div>

          {bfError && <p className="form-message form-message-error" role="alert">{bfError}</p>}

          <div className="bf-admin-actions">
            {bfActive && (
              <button
                className="button button-outline"
                type="button"
                disabled={bfSaving}
                onClick={() => handleToggleBlackFriday(false)}
              >
                Désactiver Black Friday
              </button>
            )}
            <button
              className="button button-primary"
              type="button"
              disabled={bfSaving}
              onClick={() => handleToggleBlackFriday(true)}
            >
              <Flame size={17} aria-hidden="true" />
              {bfSaving ? 'Synchronisation…' : bfActive ? 'Mettre à jour Black Friday' : 'Activer Black Friday'}
            </button>
          </div>
        </section>
      )}

      {editing !== null && (
        <ProductForm
          key={editing === 'new' ? 'new' : editing.product_id}
          product={editing === 'new' ? null : editing}
          onSaved={handleSaved}
          onCancel={() => setEditing(null)}
        />
      )}

      <section className="admin-catalog-context" aria-label="Périmètre des données affichées">
        <div className="admin-catalog-source">
          <strong>Source technique</strong>
          <span>MongoDB via GraphQL</span>
        </div>
        <p>Les produits dont le nom commence par [DÉMO] sont des données synthétiques locales, jamais des données commerciales réelles.</p>
        <p>Le stock est conservé dans PostgreSQL (schéma inventory) : il est présenté dans l’onglet Logistique. Aucune quantité fictive n’est utilisée.</p>
      </section>

      {isLoading ? (
        <LoadingState message="Chargement du catalogue administratif…" />
      ) : error ? (
        <EmptyState className="error-state" title="Catalogue administratif indisponible" description={error.message}>
          <button className="button button-primary" type="button" onClick={retry}>Réessayer</button>
        </EmptyState>
      ) : products.length === 0 ? (
        <EmptyState
          title="Aucun produit dans MongoDB"
          description="Le Product Service répond correctement, mais la collection catalogue est vide. Aucune donnée de démonstration n’est inventée."
        />
      ) : (
        <>
          <section className="admin-products-toolbar" aria-label="Filtres du catalogue administratif">
            <label className="admin-products-search">
              <Search size={19} aria-hidden="true" />
              <span className="sr-only">Rechercher un produit</span>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Nom, catégorie ou référence…"
              />
              {search && (
                <button type="button" onClick={() => setSearch('')} aria-label="Effacer la recherche">
                  <X size={17} aria-hidden="true" />
                </button>
              )}
            </label>

            <label className="admin-products-filter">
              <SlidersHorizontal size={18} aria-hidden="true" />
              <span className="sr-only">Filtrer par statut</span>
              <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                <option value="all">Tous les statuts</option>
                {statuses.map((status) => (
                  <option value={status} key={status}>{getStatusLabel(status)}</option>
                ))}
              </select>
            </label>
          </section>

          <div className="admin-products-summary" aria-live="polite">
            <p><strong>{filteredProducts.length}</strong> produit{filteredProducts.length !== 1 ? 's' : ''} affiché{filteredProducts.length !== 1 ? 's' : ''} sur {products.length}</p>
            {hasFilters && <button type="button" onClick={resetFilters}>Réinitialiser les filtres</button>}
          </div>

          {filteredProducts.length === 0 ? (
            <EmptyState title="Aucun produit trouvé" description="Modifiez la recherche ou le filtre de statut.">
              <button className="button button-primary" type="button" onClick={resetFilters}>Réinitialiser</button>
            </EmptyState>
          ) : (
            <section className="admin-products-panel" aria-label="Liste des produits">
              <div className="admin-products-header" aria-hidden="true">
                <span>Référence</span>
                <span>Produit</span>
                <span>Catégorie</span>
                <span>Prix</span>
                <span>Statut</span>
                <span>Attributs</span>
                <span>Stock</span>
                <span>{canWrite ? 'Actions' : ''}</span>
              </div>

              <div className="admin-products-list">
                {filteredProducts.map((product) => {
                  const attributes = getProductAttributes(product.attributes);

                  return (
                    <article className="admin-products-row" key={product.id || product.product_id}>
                      <div className="admin-product-field admin-product-reference" data-label="Référence">
                        <strong>#{product.product_id}</strong>
                      </div>
                      <div className="admin-product-field admin-product-main" data-label="Produit">
                        {product.status === 'active' ? (
                          <Link to={'/produits/' + product.product_id}>
                            <strong>{product.name}</strong>
                            <span>Voir la fiche boutique</span>
                          </Link>
                        ) : (
                          <div>
                            <strong>{product.name}</strong>
                            <span className="admin-unpublished-label">Non publié dans la boutique</span>
                          </div>
                        )}
                      </div>
                      <div className="admin-product-field" data-label="Catégorie">
                        <span>{product.category}</span>
                      </div>
                      <div className="admin-product-field admin-product-price" data-label="Prix">
                        {(() => {
                          const { hasPromo, basePriceCents, promoPriceCents, discountPct } = computeProductBlackFriday(product, bfActive ? campaign : null);
                          if (!hasPromo) return <strong>{formatCurrency(basePriceCents)}</strong>;
                          return (
                            <div className="price-stack">
                              <div className="price-old-row">
                                <del className="price-old">{formatCurrency(basePriceCents)}</del>
                                {discountPct > 0 && <span className="bf-pct-pill">-{discountPct}%</span>}
                              </div>
                              <strong>{formatCurrency(promoPriceCents)}</strong>
                            </div>
                          );
                        })()}
                      </div>
                      <div className="admin-product-field" data-label="Statut">
                        <span className={'admin-status-badge ' + getStatusClassName(product.status)}>{getStatusLabel(product.status)}</span>
                      </div>
                      <div className="admin-product-field" data-label="Attributs">
                        {attributes.length > 0 ? (
                          <div className="admin-product-attributes">
                            {attributes.map((attribute) => (
                              <span className="admin-attribute-chip" key={attribute.key}>{attribute.label} : {attribute.value}</span>
                            ))}
                          </div>
                        ) : (
                          <span className="admin-field-muted">Non renseignés</span>
                        )}
                      </div>
                      <div className="admin-product-field" data-label="Stock">
                        {canReadLogistics ? (
                          <Link className="admin-inline-link" to="/admin/logistique">Voir la logistique</Link>
                        ) : (
                          <span className="admin-field-muted">
                            {product.in_stock === false ? 'Rupture' : `${product.stock_available ?? '—'} dispo.`}
                          </span>
                        )}
                      </div>
                      <div className="admin-product-field admin-row-actions" data-label={canWrite ? 'Actions' : ''}>
                        {canWrite && (
                          <>
                            <button className="admin-row-action" type="button" onClick={() => openForm(product)} disabled={editing !== null || deletingId === product.product_id}>
                              <Pencil size={16} aria-hidden="true" /> Modifier
                            </button>
                            {confirmDeleteId === product.product_id ? (
                              <>
                                <button
                                  className="admin-row-action is-danger"
                                  type="button"
                                  onClick={() => handleDeleteProduct(product)}
                                  disabled={deletingId === product.product_id}
                                >
                                  {deletingId === product.product_id ? 'Suppression…' : 'Confirmer'}
                                </button>
                                <button
                                  className="admin-row-action"
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  disabled={deletingId === product.product_id}
                                >
                                  Annuler
                                </button>
                              </>
                            ) : (
                              <button
                                className="admin-row-action is-danger"
                                type="button"
                                onClick={() => { setDeleteError(''); setConfirmDeleteId(product.product_id); }}
                                disabled={editing !== null || deletingId !== null}
                              >
                                <Trash2 size={16} aria-hidden="true" /> Supprimer
                              </button>
                            )}
                          </>
                        )}
                      </div>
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
