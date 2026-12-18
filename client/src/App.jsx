import { Navigate, Route, Routes } from 'react-router-dom';
import AdminLayout from './layouts/AdminLayout.jsx';
import StoreLayout from './layouts/StoreLayout.jsx';
import LoginPage from './pages/auth/LoginPage.jsx';
import RegisterPage from './pages/auth/RegisterPage.jsx';
import AdminDashboardPage from './pages/admin/AdminDashboardPage.jsx';
import AdminOrdersPage from './pages/admin/AdminOrdersPage.jsx';
import AdminProductsPage from './pages/admin/AdminProductsPage.jsx';
import AdminLogisticsPage from './pages/admin/AdminLogisticsPage.jsx';
import AdminObservabilityPage from './pages/admin/AdminObservabilityPage.jsx';
import AdminUsersPage from './pages/admin/AdminUsersPage.jsx';
import CartPage from './pages/store/CartPage.jsx';
import CheckoutPage from './pages/store/CheckoutPage.jsx';
import HomePage from './pages/store/HomePage.jsx';
import ProductDetailsPage from './pages/store/ProductDetailsPage.jsx';
import ProductsPage from './pages/store/ProductsPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import RequireAuth from './components/auth/RequireAuth.jsx';
import { CUSTOMER_ROLES, STAFF_ROLES } from './utils/roles.js';

export default function App() {
  return (
    <Routes>
      <Route element={<StoreLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/produits" element={<ProductsPage />} />
        <Route path="/produits/:productId" element={<ProductDetailsPage />} />
        <Route path="/panier" element={<CartPage />} />
        <Route path="/commande" element={<RequireAuth allowedRoles={[...CUSTOMER_ROLES, 'admin']}><CheckoutPage /></RequireAuth>} />
        <Route path="/connexion" element={<LoginPage />} />
        <Route path="/inscription" element={<RegisterPage />} />
      </Route>

      {/* Toute la zone /admin est réservée à l'équipe Market (rôles de la matrice RBAC). */}
      <Route path="/admin" element={<RequireAuth allowedRoles={STAFF_ROLES}><AdminLayout /></RequireAuth>}>
        <Route index element={<AdminDashboardPage />} />
        <Route path="commandes" element={<RequireAuth allowedRoles={['admin', 'analyst', 'logistics']}><AdminOrdersPage /></RequireAuth>} />
        <Route path="catalogue" element={<AdminProductsPage />} />
        <Route path="logistique" element={<RequireAuth allowedRoles={['admin', 'analyst', 'logistics']}><AdminLogisticsPage /></RequireAuth>} />
        <Route path="observabilite" element={<AdminObservabilityPage />} />
        <Route path="utilisateurs" element={<RequireAuth allowedRoles={['admin']}><AdminUsersPage /></RequireAuth>} />
        {/* Anciennes adresses conservées pour ne pas casser les favoris. */}
        <Route path="produits" element={<Navigate to="/admin/catalogue" replace />} />
        <Route path="stocks" element={<Navigate to="/admin/logistique" replace />} />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
