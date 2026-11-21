import { Boxes, LayoutDashboard, PackageSearch, ShoppingCart, Users } from 'lucide-react';
import { NavLink } from 'react-router-dom';

const links = [
  { to: '/admin', label: 'Vue générale', icon: LayoutDashboard, end: true },
  { to: '/admin/produits', label: 'Produits', icon: PackageSearch },
  { to: '/admin/commandes', label: 'Commandes', icon: ShoppingCart },
  { to: '/admin/stocks', label: 'Stocks', icon: Boxes },
  { to: '/admin/utilisateurs', label: 'Utilisateurs', icon: Users },
];

export default function AdminSidebar({ isOpen, onNavigate }) {
  return (
    <aside className={`admin-sidebar ${isOpen ? 'is-open' : ''}`}>
      <div className="admin-sidebar-title">Gestion</div>
      <nav aria-label="Navigation de l'administration">
        {links.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} onClick={onNavigate}>
            <Icon size={20} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}
