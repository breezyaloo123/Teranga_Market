import { Menu, ShoppingBag, ShoppingCart, UserRound, X } from 'lucide-react';
import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import useCart from '../../hooks/useCart.js';
import useAuth from '../../hooks/useAuth.js';
import { isStaff } from '../../utils/roles.js';

export default function Header() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { itemCount } = useCart();
  const { isAuthenticated, user } = useAuth();
  const showAdmin = isAuthenticated && isStaff(user);

  const closeMenu = () => setIsMenuOpen(false);

  return (
    <header className="site-header">
      <div className="container header-inner">
        <NavLink className="brand" to="/" onClick={closeMenu}>
          <span className="brand-mark" aria-hidden="true"><ShoppingBag size={21} /></span>
          <span>Teranga <strong>Market</strong></span>
        </NavLink>

        <button
          className="icon-button menu-button"
          type="button"
          aria-label={isMenuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
          aria-expanded={isMenuOpen}
          onClick={() => setIsMenuOpen((value) => !value)}
        >
          {isMenuOpen ? <X /> : <Menu />}
        </button>

        <nav className={`main-navigation ${isMenuOpen ? 'is-open' : ''}`} aria-label="Navigation principale">
          <NavLink to="/" onClick={closeMenu}>Accueil</NavLink>
          <NavLink to="/produits" onClick={closeMenu}>Produits</NavLink>
          {showAdmin && <NavLink to="/admin" onClick={closeMenu}>Administration</NavLink>}
          <NavLink className="nav-icon-link" to="/connexion" onClick={closeMenu}>
            <UserRound size={19} /> {isAuthenticated ? 'Mon compte' : 'Compte'}
          </NavLink>
          <NavLink className="nav-icon-link cart-link" to="/panier" onClick={closeMenu} aria-label={`Panier, ${itemCount} article${itemCount !== 1 ? 's' : ''}`}>
            <ShoppingCart size={19} /> Panier <span className="cart-count" aria-hidden="true">{itemCount}</span>
          </NavLink>
        </nav>
      </div>
    </header>
  );
}
