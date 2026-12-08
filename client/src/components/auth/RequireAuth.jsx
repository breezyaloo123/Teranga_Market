import { Link, Navigate, useLocation } from 'react-router-dom';
import EmptyState from '../common/EmptyState.jsx';
import LoadingState from '../common/LoadingState.jsx';
import useAuth from '../../hooks/useAuth.js';
import { formatRoles, hasAnyRole } from '../../utils/roles.js';

// Garde de route :
// - pas de session      → redirection vers /connexion (équivalent visuel d'un 401) ;
// - session sans le rôle → écran « accès refusé » (équivalent visuel d'un 403).
export default function RequireAuth({ children, allowedRoles }) {
  const location = useLocation();
  const { isAuthenticated, isCheckingSession, logout, user } = useAuth();

  if (isCheckingSession) {
    return (
      <div className="container page-container narrow-page">
        <LoadingState message="Vérification de votre session…" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/connexion" replace state={{ from: location.pathname }} />;
  }

  if (!hasAnyRole(user, allowedRoles)) {
    return (
      <div className="container page-container narrow-page">
        <EmptyState
          className="error-state"
          title="Accès refusé"
          description={`Votre compte (${formatRoles(user?.roles) || 'aucun rôle'}) ne permet pas d'ouvrir cette page.`}
        >
          <div className="access-denied-actions">
            <Link className="button button-primary" to="/">Retour à la boutique</Link>
            <button className="button button-outline" type="button" onClick={logout}>Changer de compte</button>
          </div>
        </EmptyState>
      </div>
    );
  }

  return children;
}
