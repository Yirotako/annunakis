import { Link, Outlet, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useSettings } from '@/lib/settings';
import { useCart } from '@/lib/cart';
import { storageUrl } from '@/lib/supabase';

const LINKS = [['/catalogo', 'Catálogo'], ['/catalogo?tag=new', 'Novedades'], ['/catalogo?tag=sale', 'Ofertas'], ['/catalogo?tag=best', 'Más vendidos']] as const;
const Icon = ({ d }: { d: string }) => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;

function Header() {
  const { s } = useSettings();
  const { count } = useCart();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname, loc.search]);
  const logo = storageUrl(s.logo_url, 'branding');
  const search = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); const q = String(new FormData(e.currentTarget).get('q') ?? '').trim(); window.location.hash = `#/catalogo${q ? `?q=${encodeURIComponent(q)}` : ''}`; };
  const iconBtn = 'relative flex h-11 w-11 items-center justify-center rounded-full hover:bg-ink/5';
  return (
    <header className="sticky top-0 z-30 border-b border-ink/10 bg-bg/95 backdrop-blur">
      {s.announcement && <div className="bg-ink px-4 py-1.5 text-center text-xs text-bg">{s.announcement}</div>}
      <div className="container-x relative flex h-16 items-center gap-3">
        <button aria-label="Menú" aria-expanded={open} onClick={() => setOpen(!open)} className={`${iconBtn} lg:hidden`}><Icon d={open ? 'M6 6l12 12M18 6L6 18' : 'M4 7h16M4 12h16M4 17h16'} /></button>
        <Link to="/" className="flex items-center gap-2 text-lg font-black uppercase tracking-tight sm:text-xl">{logo && <img src={logo} alt="" className="h-8 w-auto" />}<span>{s.store_name}</span></Link>
        <nav className="ml-8 hidden gap-6 text-sm font-semibold lg:flex">{LINKS.map(([h, l]) => <Link key={h} to={h} className="transition hover:opacity-60">{l}</Link>)}</nav>
        <form onSubmit={search} className="ml-auto hidden max-w-xs flex-1 lg:block"><input name="q" placeholder="Buscar gorras…" aria-label="Buscar" className="input rounded-full" /></form>
        <div className="ml-auto flex items-center lg:ml-2">
          <Link to="/favoritos" aria-label="Favoritos" className={iconBtn}><Icon d="M12 21s-7-4.5-9.5-9A5.5 5.5 0 0 1 12 6a5.5 5.5 0 0 1 9.5 6C19 16.5 12 21 12 21z" /></Link>
          <Link to="/cuenta" aria-label="Mi cuenta" className={iconBtn}><Icon d="M20 21v-1a6 6 0 0 0-6-6h-4a6 6 0 0 0-6 6v1M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" /></Link>
          <Link to="/carrito" aria-label="Carrito" className={iconBtn}><Icon d="M6 6h15l-1.5 9h-12zM6 6L5 3H2M9 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM18 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2z" />
            {count > 0 && <span className="absolute right-0 top-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-[11px] font-bold text-white">{count}</span>}</Link>
        </div>
        {open && (
          <nav className="absolute left-0 right-0 top-full z-40 border-t border-ink/10 bg-bg shadow-lg lg:hidden">
            <form onSubmit={search} className="container-x pt-4"><input name="q" placeholder="Buscar gorras…" className="input" /></form>
            <ul className="container-x py-3">{LINKS.map(([h, l]) => <li key={h}><Link to={h} className="block py-3 text-base font-semibold">{l}</Link></li>)}</ul>
          </nav>
        )}
      </div>
    </header>
  );
}

function Footer() {
  const { s } = useSettings();
  const socials = Object.entries(s.socials ?? {}).filter(([, v]) => v);
  return (
    <footer className="mt-16 bg-ink text-bg">
      <div className="container-x grid gap-8 py-12 sm:grid-cols-3">
        <div><p className="text-xl font-black uppercase">{s.store_name}</p>{s.store_info && <p className="mt-3 text-sm opacity-70">{s.store_info}</p>}</div>
        <div className="text-sm">
          <p className="mb-3 font-semibold uppercase tracking-widest opacity-60">Contacto</p>
          {s.contact_email && <p><a href={`mailto:${s.contact_email}`} className="hover:underline">{s.contact_email}</a></p>}
          {s.whatsapp_number && <p className="mt-1">WhatsApp: {s.whatsapp_number}</p>}
          {socials.length > 0 && <ul className="mt-4 flex gap-4 capitalize">{socials.map(([k, v]) => <li key={k}><a href={v} target="_blank" rel="noopener noreferrer" className="underline-offset-4 hover:underline">{k}</a></li>)}</ul>}
        </div>
        <div className="text-sm">
          <p className="mb-3 font-semibold uppercase tracking-widest opacity-60">Tienda</p>
          <ul className="space-y-1"><li><Link to="/catalogo" className="hover:underline">Catálogo</Link></li><li><Link to="/politicas/privacidad" className="hover:underline">Aviso de privacidad</Link></li><li><Link to="/politicas/envios" className="hover:underline">Envíos y devoluciones</Link></li></ul>
        </div>
      </div>
      <p className="border-t border-bg/10 py-4 text-center text-xs opacity-50">© {new Date().getFullYear()} {s.store_name}</p>
    </footer>
  );
}

export default function StoreLayout() {
  return (<><Header /><main><Outlet /></main><Footer /></>);
}
