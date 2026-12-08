import { useState } from 'react';
import useAuth from '../../hooks/useAuth.js';
import { createProduct, updateProduct } from '../../services/productService.js';

// Convertit la saisie « 12,50 » en 1250 centimes. Math.round évite les erreurs
// d'arrondi des nombres à virgule (12.5 * 100 = 1250.0000000002 par exemple).
function eurosToCents(value) {
  const amount = Number(String(value).replace(',', '.').trim());
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return Math.round(amount * 100);
}

function initialValues(product) {
  return {
    product_id: product?.product_id ?? '',
    name: product?.name ?? '',
    category: product?.category ?? '',
    price: product ? String(product.price_cents / 100).replace('.', ',') : '',
    image_url: product?.image_url ?? '',
    status: product?.status ?? 'active',
    couleur: product?.attributes?.couleur ?? '',
    vitesse: product?.attributes?.vitesse ?? '',
    electrique: product?.attributes?.electrique == null ? '' : String(product.attributes.electrique),
  };
}

export default function ProductForm({ product, onSaved, onCancel }) {
  const isEdit = Boolean(product);
  const { accessToken, logout } = useAuth();
  const [values, setValues] = useState(() => initialValues(product));
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    // Validation côté navigateur pour un retour immédiat.
    // Le serveur reste l'autorité : le resolver GraphQL revérifie le JWT et le rôle.
    const productId = Number(values.product_id);
    const priceCents = eurosToCents(values.price);
    if (!Number.isInteger(productId) || productId <= 0) return setError('La référence doit être un entier positif.');
    if (!values.name.trim() || !values.category.trim()) return setError('Le nom et la catégorie sont obligatoires.');
    if (priceCents === null) return setError('Le prix doit être un montant positif, par exemple 249,90.');
    if (values.vitesse !== '' && !Number.isInteger(Number(values.vitesse))) return setError('La vitesse doit être un entier.');

    const input = {
      product_id: productId,
      name: values.name.trim(),
      category: values.category.trim(),
      price_cents: priceCents,
      image_url: values.image_url.trim() || '/images/products/others.jpg',
      status: values.status,
      attributes: {
        couleur: values.couleur.trim() || null,
        vitesse: values.vitesse === '' ? null : Number(values.vitesse),
        electrique: values.electrique === '' ? null : values.electrique === 'true',
      },
    };

    setIsSaving(true);
    try {
      const saved = isEdit
        ? await updateProduct(product.product_id, input, { token: accessToken })
        : await createProduct(input, { token: accessToken });
      onSaved(saved, isEdit);
    } catch (requestError) {
      if (requestError.code === 'UNAUTHENTICATED') {
        logout();
        return;
      }
      setError(requestError.code === 'FORBIDDEN'
        ? 'Votre rôle ne permet pas de modifier le catalogue (admin ou catalog_manager requis).'
        : requestError.message.includes('E11000')
          ? `La référence ${productId} existe déjà dans le catalogue.`
          : requestError.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form className="dashboard-panel product-form" onSubmit={handleSubmit} noValidate>
      <div>
        <p className="eyebrow">{isEdit ? 'Modification' : 'Création'}</p>
        <h2>{isEdit ? `Modifier le produit #${product.product_id}` : 'Nouveau produit'}</h2>
      </div>

      <div className="product-form-grid">
        <label>
          <span>Référence</span>
          <input name="product_id" type="number" min="1" step="1" value={values.product_id} onChange={handleChange} readOnly={isEdit} required />
        </label>
        <label className="product-form-wide">
          <span>Nom</span>
          <input name="name" value={values.name} onChange={handleChange} required />
          {!isEdit && <small>Un produit de test doit commencer par [DÉMO] pour rester identifiable comme synthétique.</small>}
        </label>
        <label>
          <span>Catégorie</span>
          <input name="category" value={values.category} onChange={handleChange} required />
        </label>
        <label>
          <span>Prix (€)</span>
          <input name="price" inputMode="decimal" value={values.price} onChange={handleChange} placeholder="249,90" required />
        </label>
        <label className="product-form-wide">
          <span>URL de l’image</span>
          <input name="image_url" value={values.image_url} onChange={handleChange} placeholder="/images/products/others.jpg" />
        </label>
        <label>
          <span>Statut</span>
          <select name="status" value={values.status} onChange={handleChange}>
            <option value="active">Actif (visible en boutique)</option>
            <option value="inactive">Inactif (masqué)</option>
          </select>
        </label>
        <label>
          <span>Couleur</span>
          <input name="couleur" value={values.couleur} onChange={handleChange} />
        </label>
        <label>
          <span>Vitesse (km/h)</span>
          <input name="vitesse" type="number" step="1" value={values.vitesse} onChange={handleChange} />
        </label>
        <label>
          <span>Électrique</span>
          <select name="electrique" value={values.electrique} onChange={handleChange}>
            <option value="">Non renseigné</option>
            <option value="true">Oui</option>
            <option value="false">Non</option>
          </select>
        </label>
      </div>

      {error && <p className="form-message form-message-error" role="alert">{error}</p>}

      <div className="product-form-actions">
        <button className="button button-outline" type="button" onClick={onCancel} disabled={isSaving}>Annuler</button>
        <button className="button button-primary" type="submit" disabled={isSaving}>
          {isSaving ? 'Enregistrement…' : isEdit ? 'Enregistrer les modifications' : 'Créer le produit'}
        </button>
      </div>
    </form>
  );
}
