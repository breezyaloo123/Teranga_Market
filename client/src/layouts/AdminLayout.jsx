import { LogOut, Menu, Store, X } from 'lucide-react';
import { useState } from 'react';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import AdminSidebar from '../components/layout/AdminSidebar.jsx';
import useAuth from '../hooks/useAuth.js';
import { formatRoles } from '../utils/roles.js';

export default function AdminLayout() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const { logout, user } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/connexion', { replace: true });
  }

  return (
    <div className="admin-shell">
      <header className="admin-topbar">
        <button
          className="icon-button admin-menu-button"
          type="button"
          aria-label={isSidebarOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
          onClick={() => setIsSidebarOpen((value) => !value)}
        >
          {isSidebarOpen ? <X /> : <Menu />}
        </button>
        <Link className="brand" to="/admin">Teranga <strong>Admin</strong></Link>
        <div className="admin-topbar-actions">
          <span className="admin-session" title={user?.email}>
            <strong>{user?.email}</strong>
            <small>{formatRoles(user?.roles)}</small>
          </span>
          <Link className="back-to-store" to="/"><Store size={18} /> <span>Voir la boutique</span></Link>
          <button className="icon-button admin-logout" type="button" onClick={handleLogout} aria-label="Se déconnecter" title="Se déconnecter">
            <LogOut size={18} />
          </button>
        </div>
      </header>

      <div className="admin-body">
        <AdminSidebar isOpen={isSidebarOpen} onNavigate={() => setIsSidebarOpen(false)} />
        {isSidebarOpen && <button className="sidebar-backdrop" aria-label="Fermer le menu" onClick={() => setIsSidebarOpen(false)} />}
        <main className="admin-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
