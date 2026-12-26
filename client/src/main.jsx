import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Link, NavLink, useLocation } from 'react-router-dom';
import './index.css';
import { StoreProvider, useStore, waLink, Title } from './lib.jsx';
import { Home, Shop, Product, FindDisplay } from './pages/Catalog.jsx';
import { Cart, Wishlist, Repairs, Track, Login, Account, Contact } from './pages/Customer.jsx';
import Admin from './pages/Admin.jsx';

const NAV = [['/shop', 'Shop'], ['/find-mobile-display', 'Find Display'], ['/repairs', 'Repairs'], ['/track', 'Track'], ['/contact', 'Contact']];

function Brand() {
  const { settings } = useStore();
  return (
    <Link to="/" className="flex min-w-0 items-center gap-3">
      {settings.logo
        ? <img src={settings.logo} alt={`${settings.business_name} logo`} className="h-12 w-auto max-w-44 object-contain" />
        : <span className="text-sm font-black leading-tight tracking-wide sm:text-base">{settings.business_name}</span>}
    </Link>
  );
}

function Layout() {
  const { settings, user, cart } = useStore();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);
  const count = cart.reduce((s, i) => s + i.qty, 0);
  const wa = waLink(settings, `Hello ${settings.business_name}, I have an enquiry.`);
  const link = ({ isActive }) => `block py-2 lg:py-0 ${isActive ? 'text-cyan' : 'text-slate-200 hover:text-cyan'}`;
  const links = (
    <>
      {NAV.map(([to, t]) => <NavLink key={to} to={to} className={link}>{t}</NavLink>)}
      <NavLink to="/wishlist" className={link}>Wishlist</NavLink>
      <NavLink to={user ? '/account' : '/login'} className={link}>{user ? 'Account' : 'Sign in'}</NavLink>
      {user?.role === 'admin' && <NavLink to="/admin" className={link}>Admin</NavLink>}
    </>
  );
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-navy/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Brand />
          <nav className="hidden items-center gap-5 text-sm font-medium lg:flex">{links}</nav>
          <div className="flex shrink-0 gap-2">
            <Link to="/cart" className="btn btn-primary !px-4 !py-2 text-sm">Cart ({count})</Link>
            <button className="btn btn-ghost !px-4 !py-2 text-sm lg:hidden" aria-expanded={open} onClick={() => setOpen(!open)}>Menu</button>
          </div>
        </div>
        {open && <nav className="border-t border-white/10 px-4 py-2 lg:hidden">{links}</nav>}
        <div className="h-0.5 bg-linear-to-r from-cyan via-electric via-40% to-orange" />
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/shop" element={<Shop />} />
          <Route path="/product/:id" element={<Product />} />
          <Route path="/find-mobile-display" element={<FindDisplay />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/wishlist" element={<Wishlist />} />
          <Route path="/repairs" element={<Repairs />} />
          <Route path="/track" element={<Track />} />
          <Route path="/login" element={<Login />} />
          <Route path="/account" element={<Account />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/admin/*" element={<Admin />} />
          <Route path="*" element={<><Title>Page not found</Title><Link className="btn btn-primary" to="/">Go home</Link></>} />
        </Routes>
      </main>
      <footer className="border-t border-white/10 px-4 py-8 text-sm text-slate-400">
        <div className="mx-auto max-w-6xl space-y-2">
          <p className="font-bold text-white">{settings.business_name}</p>
          {settings.address && <p>{settings.address}</p>}
          <p>{[settings.phone, settings.email, settings.gstin && `GSTIN ${settings.gstin}`].filter(Boolean).join(' · ')}</p>
          <p>Brand and model names belong to their owners and are used only to describe compatibility.</p>
        </div>
      </footer>
      {wa && <a href={wa} target="_blank" rel="noreferrer" className="btn fixed bottom-4 right-4 z-40 bg-teal text-navy shadow-2xl">WhatsApp us</a>}
    </div>
  );
}

createRoot(document.getElementById('root')).render(
  <BrowserRouter><StoreProvider><Layout /></StoreProvider></BrowserRouter>,
);
