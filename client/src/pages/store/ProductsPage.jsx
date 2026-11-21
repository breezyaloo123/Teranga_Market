import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import EmptyState from '../../components/common/EmptyState.jsx';
import PageIntro from '../../components/common/PageIntro.jsx';
import ProductCard from '../../components/products/ProductCard.jsx';
import { demoProducts } from '../../mocks/products.js';

const categories = ['Tous', ...new Set(demoProducts.map((product) => product.category))];

export default function ProductsPage() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Tous');
  const [sort, setSort] = useState('featured');

  const filteredProducts = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase('fr');
    const results = demoProducts.filter((product) => {
      const matchesCategory = category === 'Tous' || product.category === category;
      const matchesSearch = !normalizedSearch
        || product.name.toLocaleLowerCase('fr').includes(normalizedSearch)
        || product.description.toLocaleLowerCase('fr').includes(normalizedSearch);

      return product.status === 'active' && matchesCategory && matchesSearch;
    });

    return [...results].sort((first, second) => {
      if (sort === 'price-asc') return first.price_cents - second.price_cents;
      if (sort === 'price-desc') return second.price_cents - first.price_cents;
      return first.product_id - second.product_id;
    });
  }, [category, search, sort]);

  const resetFilters = () => {
    setSearch('');
    setCategory('Tous');
    setSort('featured');
  };

  return (
    <div className="container page-container">
      <PageIntro eyebrow="Boutique" title="Tous nos produits" description="Explorez une première version du catalogue. Les données de démonstration seront ensuite remplacées par celles du Product Service." />

      <section className="catalog-toolbar" aria-label="Filtres du catalogue">
        <label className="catalog-search">
          <Search size={19} aria-hidden="true" />
          <span className="sr-only">Rechercher un produit</span>
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Rechercher un produit…" />
          {search && <button type="button" onClick={() => setSearch('')} aria-label="Effacer la recherche"><X size={17} /></button>}
        </label>
        <label className="catalog-sort">
          <SlidersHorizontal size={18} aria-hidden="true" />
          <span className="sr-only">Trier les produits</span>
          <select value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="featured">Sélection</option>
            <option value="price-asc">Prix croissant</option>
            <option value="price-desc">Prix décroissant</option>
          </select>
        </label>
      </section>

      <div className="category-filters" aria-label="Filtrer par catégorie">
        {categories.map((item) => (
          <button className={category === item ? 'is-active' : ''} type="button" key={item} onClick={() => setCategory(item)}>{item}</button>
        ))}
      </div>

      <div className="catalog-summary">
        <p><strong>{filteredProducts.length}</strong> produit{filteredProducts.length > 1 ? 's' : ''}</p>
        {(search || category !== 'Tous' || sort !== 'featured') && <button type="button" onClick={resetFilters}>Réinitialiser les filtres</button>}
      </div>

      {filteredProducts.length > 0 ? (
        <section className="product-grid" aria-live="polite">
          {filteredProducts.map((product) => <ProductCard product={product} key={product.product_id} />)}
        </section>
      ) : (
        <EmptyState title="Aucun produit trouvé" description="Essayez un autre mot ou réinitialisez les filtres.">
          <button className="button button-primary" type="button" onClick={resetFilters}>Réinitialiser</button>
        </EmptyState>
      )}
    </div>
  );
}
