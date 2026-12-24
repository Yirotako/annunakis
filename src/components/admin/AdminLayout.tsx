import { Link, NavLink, Outlet } from 'react-router-dom';
import { useSettings } from '@/lib/settings';

const NAV = [['/admin', 'Dashboard'], ['/admin/pedidos', 'Pedidos'], ['/admin/productos', 'Productos'], ['/admin/categorias', 'Categorías'], ['/admin/inventario', 'Inventario'], ['/admin/clientes', 'Clientes'], ['/admin/cupones', 'Cupones'], ['/admin/opiniones', 'Opiniones'], ['/admin/ajustes', 'Ajustes']];

export default function AdminLayout() {
  const { s } = useSettings();
  return (
    <div className="min-h-screen lg:flex">
      <aside className="border-b border-ink/10 bg-card lg:min-h-screen lg:w-56 lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between px-4 py-3 lg:block"><p className="font-black uppercase">{s.store_name}<span className="block text-[10px] font-semibold tracking-widest text-ink/50">PANEL ADMIN</span></p><Link to="/" className="text-xs underline lg:mt-2 lg:inline-block">Ver tienda</Link></div>
        <nav className="flex gap-1 overflow-x-auto px-2 pb-2 lg:flex-col lg:px-3">{NAV.map(([h, l]) => <NavLink key={h} to={h} end={h === '/admin'} className={({ isActive }) => `whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold hover:bg-bg ${isActive ? 'bg-bg' : ''}`}>{l}</NavLink>)}</nav>
      </aside>
      <div className="min-w-0 flex-1 p-4 sm:p-8"><Outlet /></div>
    </div>
  );
}
