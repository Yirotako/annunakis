import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/lib/auth';
import { CartProvider } from '@/lib/cart';
import { SettingsProvider } from '@/lib/settings';
import { configured } from '@/lib/supabase';
import StoreLayout from '@/components/StoreLayout';
import AdminLayout from '@/components/admin/AdminLayout';
import Home from '@/pages/Home';
import Catalog from '@/pages/Catalog';
import ProductPage from '@/pages/ProductPage';
import CartPage from '@/pages/CartPage';
import Checkout from '@/pages/Checkout';
import Confirmation from '@/pages/Confirmation';
import { Login, Recover, Register, Reset } from '@/pages/Auth';
import Account from '@/pages/Account';
import Favorites from '@/pages/Favorites';
import Policy from '@/pages/Policy';
import Dashboard from '@/pages/admin/Dashboard';
import { ProductEdit, ProductList } from '@/pages/admin/Products';
import { Categories, Coupons, Customers, CustomerDetail, Reviews } from '@/pages/admin/Misc';
import Inventory from '@/pages/admin/Inventory';
import { OrderDetail, Orders } from '@/pages/admin/Orders';
import AdminSettings from '@/pages/admin/AdminSettings';

function RequireAuth() {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <p className="p-10 text-center text-ink/60">Cargando…</p>;
  return user ? <Outlet /> : <Navigate to={`/login?next=${encodeURIComponent(loc.pathname)}`} replace />;
}
function RequireAdmin() {
  const { user, loading, isAdmin } = useAuth();
  if (loading) return <p className="p-10 text-center text-ink/60">Cargando…</p>;
  if (!user) return <Navigate to="/login?next=/admin" replace />;
  return isAdmin ? <Outlet /> : <Navigate to="/" replace />;
}

export default function App() {
  if (!configured) return (
    <div className="container-x max-w-xl py-20">
      <h1 className="text-2xl font-black">Falta configurar Supabase</h1>
      <p className="mt-3 text-sm">Define <code>VITE_SUPABASE_URL</code> y <code>VITE_SUPABASE_ANON_KEY</code> (en GitHub: Settings → Secrets and variables → Actions → Variables) y vuelve a desplegar. Mira DEPLOY.md.</p>
    </div>
  );
  return (
    <SettingsProvider>
      <AuthProvider>
        <CartProvider>
          <Routes>
            <Route element={<StoreLayout />}>
              <Route index element={<Home />} />
              <Route path="catalogo" element={<Catalog />} />
              <Route path="producto/:slug" element={<ProductPage />} />
              <Route path="carrito" element={<CartPage />} />
              <Route path="checkout" element={<Checkout />} />
              <Route path="pedido/confirmacion" element={<Confirmation />} />
              <Route path="login" element={<Login />} />
              <Route path="registro" element={<Register />} />
              <Route path="recuperar" element={<Recover />} />
              <Route path="restablecer" element={<Reset />} />
              <Route path="politicas/:slug" element={<Policy />} />
              <Route element={<RequireAuth />}>
                <Route path="cuenta" element={<Account />} />
                <Route path="favoritos" element={<Favorites />} />
              </Route>
              <Route path="*" element={<p className="container-x py-20 text-center">Página no encontrada.</p>} />
            </Route>
            <Route element={<RequireAdmin />}>
              <Route path="admin" element={<AdminLayout />}>
                <Route index element={<Dashboard />} />
                <Route path="productos" element={<ProductList />} />
                <Route path="productos/nuevo" element={<ProductEdit />} />
                <Route path="productos/:id" element={<ProductEdit />} />
                <Route path="categorias" element={<Categories />} />
                <Route path="inventario" element={<Inventory />} />
                <Route path="pedidos" element={<Orders />} />
                <Route path="pedidos/:id" element={<OrderDetail />} />
                <Route path="clientes" element={<Customers />} />
                <Route path="clientes/:id" element={<CustomerDetail />} />
                <Route path="cupones" element={<Coupons />} />
                <Route path="opiniones" element={<Reviews />} />
                <Route path="ajustes" element={<AdminSettings />} />
              </Route>
            </Route>
          </Routes>
        </CartProvider>
      </AuthProvider>
    </SettingsProvider>
  );
}
