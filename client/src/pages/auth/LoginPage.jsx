import { Link } from 'react-router-dom';

export default function LoginPage() {
  return (
    <div className="container auth-page">
      <section className="auth-card">
        <p className="eyebrow">Espace personnel</p>
        <h1>Connexion</h1>
        <p className="muted">Le formulaire sera branché quand le backend fournira une route de connexion JWT.</p>
        <form onSubmit={(event) => event.preventDefault()}>
          <label htmlFor="email">Adresse e-mail</label>
          <input id="email" type="email" placeholder="vous@exemple.com" disabled />
          <label htmlFor="password">Mot de passe</label>
          <input id="password" type="password" placeholder="••••••••" disabled />
          <button className="button button-primary button-full" type="submit" disabled>Se connecter</button>
        </form>
        <p className="auth-switch">Pas encore de compte ? <Link to="/inscription">Créer un compte</Link></p>
      </section>
    </div>
  );
}
