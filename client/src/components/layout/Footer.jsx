import { Link } from 'react-router-dom';
import useAuth from '../../hooks/useAuth.js';
import { isStaff } from '../../utils/roles.js';

export default function Footer() {
  const { isAuthenticated, user } = useAuth();
  const showAdmin = isAuthenticated && isStaff(user);

  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div>
          <p className="footer-brand">Teranga Market</p>
          <p>Une boutique simple, locale et accueillante.</p>
        </div>
        <div className="footer-links">
          <Link to="/produits">Catalogue</Link>
          <Link to="/connexion">Mon compte</Link>
          {showAdmin && <Link to="/admin">Administration</Link>}
        </div>
      </div>
    </footer>
  );
}
