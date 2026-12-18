import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <main className="not-found-page">
      <p className="eyebrow">Erreur 404</p>
      <h1>Cette page n’existe pas.</h1>
      <p>Vérifiez l’adresse ou revenez à l’accueil de Teranga Market.</p>
      <Link className="button button-primary" to="/">Retour à l’accueil</Link>
    </main>
  );
}
