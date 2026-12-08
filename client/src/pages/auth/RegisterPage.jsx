import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import useAuth from '../../hooks/useAuth.js';
import { isStaff } from '../../utils/roles.js';

export default function RegisterPage() {
  const navigate = useNavigate();
  const { isAuthenticated, register, user } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError({ message: 'Le mot de passe doit contenir au moins 8 caractères.' });
      return;
    }

    setIsSubmitting(true);
    try {
      const session = await register(email.trim(), password);
      navigate(isStaff(session.user) ? '/admin' : '/', { replace: true });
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
          <p className="eyebrow">Session active</p>
          <h1>Vous êtes déjà connecté</h1>
          <p className="muted">{user?.email}</p>
          <Link className="button button-primary button-full" to={isStaff(user) ? '/admin' : '/'}>
            {isStaff(user) ? 'Ouvrir l’administration' : 'Retour à la boutique'}
          </Link>
        </section>
      </div>
    );
  }

  return (
    <div className="container auth-page">
      <section className="auth-card">
        <p className="eyebrow">Nouveau client</p>
        <h1>Créer un compte</h1>
        <p className="muted">Créez votre compte client pour passer commande sur Teranga Market.</p>
        {error && <p className="form-message form-message-error" role="alert">{error.message}</p>}
        <form onSubmit={handleSubmit}>
          <label htmlFor="register-email">Adresse e-mail</label>
          <input
            id="register-email"
            type="email"
            autoComplete="email"
            placeholder="vous@exemple.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
          <label htmlFor="register-password">Mot de passe</label>
          <input
            id="register-password"
            type="password"
            autoComplete="new-password"
            placeholder="8 caractères minimum"
            minLength={8}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          <button className="button button-primary button-full" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Création…' : 'S’inscrire'}
          </button>
        </form>
        <p className="auth-switch">Déjà inscrit ? <Link to="/connexion">Se connecter</Link></p>
      </section>
    </div>
  );
}
