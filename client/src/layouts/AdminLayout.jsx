import { Menu, Store, X } from 'lucide-react';
import { useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import AdminSidebar from '../components/layout/AdminSidebar.jsx';

export default function AdminLayout() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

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
        <Link className="back-to-store" to="/"><Store size={18} /> Voir la boutique</Link>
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
