import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import EmptyState from '../../components/common/EmptyState.jsx';
import LoadingState from '../../components/common/LoadingState.jsx';
import PageIntro from '../../components/common/PageIntro.jsx';
import useProducts from '../../hooks/useProducts.js';
import { formatCurrency } from '../../utils/formatCurrency.js';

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
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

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
        description="Consultez les produits enregistrés dans MongoDB. Les actions d’écriture seront ajoutées après la sécurisation JWT et la validation des rôles."
      >
        <span className="admin-readonly-badge">Lecture seule</span>
      </PageIntro>

      <section className="admin-catalog-context" aria-label="Périmètre des données affichées">
        <div className="admin-catalog-source">
          <strong>Source technique</strong>
          <span>MongoDB via GraphQL</span>
        </div>
        <p>Les produits dont le nom commence par [DÉMO] sont des données synthétiques locales, jamais des données commerciales réelles.</p>
        <p>Le stock est conservé dans PostgreSQL et sera affiché après connexion de l’API Stock. Aucune quantité fictive n’est utilisée.</p>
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
                        <strong>{formatCurrency(product.price_cents)}</strong>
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
                        <span className="admin-stock-pending">API à connecter</span>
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
