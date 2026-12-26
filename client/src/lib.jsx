import { createContext, useContext, useEffect, useState, useCallback } from 'react';

export async function api(url, { method = 'GET', body } = {}) {
  const isForm = body instanceof FormData;
  const res = await fetch(`/api${url}`, {
    method,
    headers: { 'X-Requested-With': 'git-web', ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Request failed'), { fields: data.fields || {}, status: res.status });
  return data;
}

export function useApi(url) {
  const [state, set] = useState({ data: null, error: '', loading: !!url });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!url) return set({ data: null, error: '', loading: false });
    let live = true;
    set((s) => ({ ...s, loading: true, error: '' }));
    api(url).then((data) => live && set({ data, error: '', loading: false }), (e) => live && set({ data: null, error: e.message, loading: false }));
    return () => { live = false; };
  }, [url, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}

export const inr = (n) => (n === null || n === undefined ? 'Price on request' : `₹${Number(n).toLocaleString('en-IN')}`);
export const label = (s) => s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
export const waLink = (settings, text) => (settings.whatsapp ? `https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(text)}` : null);

const Store = createContext(null);
export const useStore = () => useContext(Store);

function readCart() {
  try { const c = JSON.parse(localStorage.getItem('git_cart')); return Array.isArray(c) ? c : []; } catch { return []; }
}

export function StoreProvider({ children }) {
  const [user, setUser] = useState(undefined);
  const [settings, setSettings] = useState({ business_name: 'GLOBAL INDIA TELECOM' });
  const [cart, setCart] = useState(readCart);
  const [wishIds, setWish] = useState([]);
  const [toast, setToast] = useState('');

  const loadSettings = useCallback(() => api('/settings').then(setSettings).catch(() => {}), []);
  useEffect(() => { api('/auth/me').then((d) => setUser(d.user)).catch(() => setUser(null)); loadSettings(); }, [loadSettings]);
  useEffect(() => { try { localStorage.setItem('git_cart', JSON.stringify(cart)); } catch { /* private mode */ } }, [cart]);
  useEffect(() => { if (user) api('/wishlist').then((l) => setWish(l.map((p) => p.id))).catch(() => {}); else setWish([]); }, [user]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2500); return () => clearTimeout(t); }, [toast]);

  const same = (a, b) => a.kind === b.kind && a.id === b.id && a.install === b.install && (a.model_id || 0) === (b.model_id || 0);
  const addToCart = (item) => {
    setCart((c) => (c.some((x) => same(x, item)) ? c.map((x) => (same(x, item) ? { ...x, qty: Math.min(20, x.qty + 1) } : x)) : [...c, { ...item, qty: 1 }]));
    setToast('Added to cart');
  };
  const setQty = (item, qty) => setCart((c) => (qty < 1 ? c.filter((x) => !same(x, item)) : c.map((x) => (same(x, item) ? { ...x, qty: Math.min(20, qty) } : x))));
  const toggleWish = async (id) => {
    if (!user) return setToast('Sign in to save items to your wishlist');
    const has = wishIds.includes(id);
    try {
      await api(`/wishlist/${id}`, { method: has ? 'DELETE' : 'PUT' });
      setWish((w) => (has ? w.filter((x) => x !== id) : [...w, id]));
      setToast(has ? 'Removed from wishlist' : 'Saved to wishlist');
    } catch (e) { setToast(e.message); }
  };

  return (
    <Store.Provider value={{ user, setUser, settings, loadSettings, cart, addToCart, setQty, clearCart: () => setCart([]), wishIds, toggleWish }}>
      {children}
      {toast && <div role="status" className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-white px-5 py-2 text-sm font-semibold text-navy shadow-xl">{toast}</div>}
    </Store.Provider>
  );
}

/* ---------- Shared UI ---------- */
export function Field({ name, label: text, errors = {}, type = 'text', options, hint, ...rest }) {
  const id = `f-${name}`;
  const common = { id, name, 'aria-invalid': !!errors[name], ...rest };
  return (
    <div className="block text-sm">
      {type === 'checkbox' ? (
        <label className="flex items-center gap-2"><input type="checkbox" value="1" {...common} /> {text}</label>
      ) : (
        <>
          <label htmlFor={id} className="mb-1 block text-slate-300">{text}{rest.required && <span className="text-orange"> *</span>}</label>
          {type === 'select' ? <select {...common}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
            : type === 'textarea' ? <textarea rows={3} {...common} /> : <input type={type} {...common} />}
        </>
      )}
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
      {errors[name] && <p className="mt-1 text-xs text-orange">{errors[name]}</p>}
    </div>
  );
}

/* Handles submit, busy state and server-side field errors for every form. */
export function Form({ onSubmit, submit, children, className = 'space-y-4', multipart }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState({ message: '', fields: {} });
  const handle = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    for (const box of form.querySelectorAll('input[type=checkbox][name]')) fd.set(box.name, box.checked ? '1' : '0');
    setBusy(true); setErr({ message: '', fields: {} });
    try { await onSubmit(multipart ? fd : Object.fromEntries(fd), form); }
    catch (x) { setErr({ message: x.message, fields: x.fields || {} }); }
    finally { setBusy(false); }
  };
  return (
    <form onSubmit={handle} className={className}>
      {children(err.fields)}
      {err.message && <p role="alert" className="rounded-lg border border-orange/50 bg-orange/10 p-3 text-sm text-orange">{err.message}</p>}
      <button className="btn btn-primary" disabled={busy}>{busy ? 'Please wait…' : submit}</button>
    </form>
  );
}

export const State = ({ loading, error, empty, emptyText = 'Nothing here yet.' }) =>
  loading ? <p className="py-10 text-center text-slate-400">Loading…</p>
    : error ? <p role="alert" className="py-10 text-center text-orange">{error}</p>
      : empty ? <p className="py-10 text-center text-slate-400">{emptyText}</p> : null;

export const Title = ({ children, sub }) => (
  <div className="mb-6">
    <h1 className="text-3xl font-black tracking-tight sm:text-4xl">{children}</h1>
    {sub && <p className="mt-2 max-w-2xl text-slate-400">{sub}</p>}
  </div>
);
