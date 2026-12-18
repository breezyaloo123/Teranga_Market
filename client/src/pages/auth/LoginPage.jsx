import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import useAuth from '../../hooks/useAuth.js';
import { formatRoles, isStaff } from '../../utils/roles.js';

export default function LoginPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, login, logout, user } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const requestedPath = location.state?.from;
  const hasRequestedPath = typeof requestedPath === 'string' && requestedPath.startsWith('/');

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const session = await login(email, password);
      // Sans page demandée, l'équipe arrive sur l'administration et le client sur la boutique.
      const defaultPath = isStaff(session.user) ? '/admin' : '/';
      navigate(hasRequestedPath ? requestedPath : defaultPath, { replace: true });
    } catch (requestError) {
      setError(requestError);
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isAuthenticated) {
    return (
      <div className="container auth-page">
        <section className="auth-card">
          <p className="eyebrow">{isStaff(user) ? 'Session équipe Market' : 'Session client'}</p>
          <h1>Vous êtes connecté</h1>
          <p className="muted">{user?.email}</p>
          <p className="auth-session-role">Rôle : {formatRoles(user?.roles) || 'non renseigné'}</p>
          {isStaff(user) ? (
            <Link className="button button-primary button-full" to="/admin">Ouvrir l’administration</Link>
          ) : (
            <Link className="button button-primary button-full" to="/commande">Reprendre ma commande</Link>
          )}
          <button className="button button-outline button-full" type="button" onClick={logout}>Se déconnecter</button>
        </section>
      </div>
    );
  }

  return (
    <div className="container auth-page">
      <section className="auth-card">
        <p className="eyebrow">Espace personnel</p>
        <h1>Connexion</h1>
        <p className="muted">Clients : identifiez-vous pour finaliser votre commande. Équipe Market : accédez à l’administration.</p>
        {requestedPath && <p className="auth-notice">Votre panier est conservé. Connectez-vous pour continuer.</p>}
        {error && <p className="form-message form-message-error" role="alert">{error.message}</p>}
        <form onSubmit={handleSubmit}>
          <label htmlFor="email">Adresse e-mail</label>
          <input id="email" type="email" autoComplete="email" placeholder="vous@exemple.com" value={email} onChange={(event) => setEmail(event.target.value)} required />
          <label htmlFor="password">Mot de passe</label>
          <input id="password" type="password" autoComplete="current-password" placeholder="••••••••" value={password} onChange={(event) => setPassword(event.target.value)} required />
          <button className="button button-primary button-full" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Connexion…' : 'Se connecter'}
          </button>
        </form>
        <p className="auth-switch">Pas encore de compte ? <Link to="/inscription">Créer un compte</Link></p>
      </section>
    </div>
  );
}
