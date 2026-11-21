import { Link } from 'react-router-dom';

export default function Footer() {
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
          <Link to="/admin">Administration</Link>
        </div>
      </div>
    </footer>
  );
}
