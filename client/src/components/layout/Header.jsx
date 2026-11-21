import { Menu, ShoppingBag, ShoppingCart, UserRound, X } from 'lucide-react';
import { useState } from 'react';
import { NavLink } from 'react-router-dom';

export default function Header() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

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
          <NavLink to="/admin" onClick={closeMenu}>Administration</NavLink>
          <NavLink className="nav-icon-link" to="/connexion" onClick={closeMenu}>
            <UserRound size={19} /> Compte
          </NavLink>
          <NavLink className="nav-icon-link cart-link" to="/panier" onClick={closeMenu}>
            <ShoppingCart size={19} /> Panier <span className="cart-count">0</span>
          </NavLink>
        </nav>
      </div>
    </header>
  );
}
