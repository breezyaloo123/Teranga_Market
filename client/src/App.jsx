import { Route, Routes } from 'react-router-dom';
import AdminLayout from './layouts/AdminLayout.jsx';
import StoreLayout from './layouts/StoreLayout.jsx';
import LoginPage from './pages/auth/LoginPage.jsx';
import RegisterPage from './pages/auth/RegisterPage.jsx';
import AdminDashboardPage from './pages/admin/AdminDashboardPage.jsx';
import AdminOrdersPage from './pages/admin/AdminOrdersPage.jsx';
import AdminProductsPage from './pages/admin/AdminProductsPage.jsx';
import AdminStocksPage from './pages/admin/AdminStocksPage.jsx';
import AdminUsersPage from './pages/admin/AdminUsersPage.jsx';
import CartPage from './pages/store/CartPage.jsx';
import CheckoutPage from './pages/store/CheckoutPage.jsx';
import HomePage from './pages/store/HomePage.jsx';
import ProductDetailsPage from './pages/store/ProductDetailsPage.jsx';
import ProductsPage from './pages/store/ProductsPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';

export default function App() {
  return (
    <Routes>
      <Route element={<StoreLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/produits" element={<ProductsPage />} />
        <Route path="/produits/:productId" element={<ProductDetailsPage />} />
        <Route path="/panier" element={<CartPage />} />
        <Route path="/commande" element={<CheckoutPage />} />
        <Route path="/connexion" element={<LoginPage />} />
        <Route path="/inscription" element={<RegisterPage />} />
      </Route>

      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<AdminDashboardPage />} />
        <Route path="produits" element={<AdminProductsPage />} />
        <Route path="commandes" element={<AdminOrdersPage />} />
        <Route path="stocks" element={<AdminStocksPage />} />
        <Route path="utilisateurs" element={<AdminUsersPage />} />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
