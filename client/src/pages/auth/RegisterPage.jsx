import { Link } from 'react-router-dom';

export default function RegisterPage() {
  return (
    <div className="container auth-page">
      <section className="auth-card">
        <p className="eyebrow">Nouveau client</p>
        <h1>Créer un compte</h1>
        <p className="muted">Cette page préparera l’inscription dès que le contrat de l’API sera validé.</p>
        <form onSubmit={(event) => event.preventDefault()}>
          <label htmlFor="register-email">Adresse e-mail</label>
          <input id="register-email" type="email" placeholder="vous@exemple.com" disabled />
          <label htmlFor="register-password">Mot de passe</label>
          <input id="register-password" type="password" placeholder="8 caractères minimum" disabled />
          <button className="button button-primary button-full" type="submit" disabled>S’inscrire</button>
        </form>
        <p className="auth-switch">Déjà inscrit ? <Link to="/connexion">Se connecter</Link></p>
      </section>
    </div>
  );
}
