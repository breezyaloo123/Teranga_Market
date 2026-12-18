import { Activity, Boxes, LayoutDashboard, PackageSearch, ShoppingCart, Users } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import useAuth from '../../hooks/useAuth.js';
import { hasAnyRole, STAFF_ROLES } from '../../utils/roles.js';

// Les 5 onglets de l'énoncé, plus Utilisateurs réservé à l'administrateur.
// `roles` reprend la matrice des droits côté serveur : masquer un onglet est un confort,
// la vraie protection reste le contrôle du JWT par chaque microservice.
export const ADMIN_LINKS = [
  { to: '/admin', label: 'Vue d’ensemble', icon: LayoutDashboard, end: true, roles: STAFF_ROLES },
  { to: '/admin/commandes', label: 'Commandes', icon: ShoppingCart, roles: ['admin', 'analyst', 'logistics'] },
  { to: '/admin/catalogue', label: 'Catalogue', icon: PackageSearch, roles: STAFF_ROLES },
  { to: '/admin/logistique', label: 'Logistique', icon: Boxes, roles: ['admin', 'analyst', 'logistics'] },
  { to: '/admin/observabilite', label: 'Observabilité', icon: Activity, roles: STAFF_ROLES },
  { to: '/admin/utilisateurs', label: 'Utilisateurs', icon: Users, roles: ['admin'] },
];

export default function AdminSidebar({ isOpen, onNavigate }) {
  const { user } = useAuth();
  const links = ADMIN_LINKS.filter((link) => hasAnyRole(user, link.roles));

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
