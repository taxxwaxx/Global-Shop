import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams, Navigate } from 'react-router-dom';
import { api, useApi, useStore, inr, label, waLink, Field, Form, State, Title } from '../lib.jsx';
import { ProductCard } from './Catalog.jsx';

export function Cart() {
  const { cart, setQty, clearCart, settings, user } = useStore();
  const [quote, setQuote] = useState(null);
  const [error, setError] = useState('');
  const [order, setOrder] = useState(null);
  const [fulfilment, setFulfilment] = useState('pickup');

  useEffect(() => {
    let live = true;
    setError(''); setQuote(null);
    if (cart.length) api('/cart/quote', { method: 'POST', body: { items: cart } }).then((q) => live && setQuote(q), (e) => live && setError(e.message));
    return () => { live = false; };
  }, [cart]);

  if (order) return <><Title sub="Save your order number. We will contact you to confirm. Payment is collected at pickup or delivery.">Order placed</Title><Record r={order} kind="order" /></>;
  if (!cart.length) return <><Title>Your cart is empty</Title><Link to="/shop" className="btn btn-primary">Browse accessories</Link></>;
  if (error) return <><State error={error} /><button className="btn btn-ghost" onClick={clearCart}>Clear cart</button></>;
  if (!quote) return <State loading />;

  const fee = fulfilment === 'delivery' ? Number(settings.delivery_fee) || 0 : 0;
  const total = quote.subtotal + quote.install_total + fee;
  const wa = waLink(settings, `Order enquiry:\n${quote.lines.map((l) => `• ${l.qty} × ${l.name}${l.install ? ' + installation' : ''} (${inr(l.price)})`).join('\n')}\nTotal: ${inr(total)}`);
  return (
    <>
      <Title>Cart and checkout</Title>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          {quote.lines.map((l) => (
            <div key={`${l.kind}-${l.id}-${l.install}-${l.model_id}`} className="card !p-4">
              <p className="font-semibold">{l.name}</p>
              <p className="text-sm text-slate-400">{inr(l.price)}{l.install ? ` + installation ${inr(l.install_fee)}` : ''}</p>
              {l.problem && <p className="text-sm text-orange">{l.problem}</p>}
              <div className="mt-2 flex items-center gap-3">
                <button className="btn btn-ghost !px-3 !py-1" aria-label="Decrease quantity" onClick={() => setQty(l, l.qty - 1)}>−</button>
                <span>{l.qty}</span>
                <button className="btn btn-ghost !px-3 !py-1" aria-label="Increase quantity" disabled={l.qty >= l.available} onClick={() => setQty(l, l.qty + 1)}>+</button>
                <button className="ml-auto cursor-pointer text-sm text-magenta" onClick={() => setQty(l, 0)}>Remove</button>
              </div>
            </div>
          ))}
          <div className="card space-y-1 !p-4 text-sm">
            <p>Items: {inr(quote.subtotal)}</p>
            {quote.install_total > 0 && <p>Installation: {inr(quote.install_total)}</p>}
            {fee > 0 && <p>Delivery: {inr(fee)}</p>}
            <p className="text-xl font-black">Total: {inr(total)}</p>
          </div>
          {wa && <a className="btn bg-teal text-navy" href={wa} target="_blank" rel="noreferrer">Order on WhatsApp</a>}
        </div>
        <div className="card">
          <h2 className="mb-4 text-xl font-bold">Your details</h2>
          <Form submit={`Place order (${inr(total)})`} onSubmit={async (v) => { const o = await api('/orders', { method: 'POST', body: { ...v, items: cart } }); setOrder(o); clearCart(); }}>
            {(e) => (
              <>
                <Field name="name" label="Name" errors={e} required defaultValue={user?.name || ''} />
                <Field name="phone" label="Mobile number" type="tel" errors={e} required defaultValue={user?.phone || ''} />
                <Field name="email" label="Email" type="email" errors={e} defaultValue={user?.email || ''} />
                <Field name="fulfilment" label="How will you get it?" type="select" errors={e} value={fulfilment} onChange={(x) => setFulfilment(x.target.value)}
                  options={[['pickup', 'Collect from store'], ...(settings.delivery_enabled === '1' ? [['delivery', 'Delivery']] : [])]} />
                {fulfilment === 'delivery' && <><Field name="address" label="Address" type="textarea" errors={e} required /><Field name="pincode" label="PIN code" errors={e} required inputMode="numeric" /></>}
                <Field name="notes" label="Notes" type="textarea" errors={e} />
                <p className="text-xs text-slate-400">Pay at pickup or on delivery. No online payment is taken.</p>
                {!quote.ok && <p className="text-sm text-orange">Fix the items marked above before ordering.</p>}
              </>
            )}
          </Form>
        </div>
      </div>
    </>
  );
}

function Record({ r, kind }) {
  return (
    <div className="card space-y-3">
      <p className="text-lg font-black text-cyan">{r.number}</p>
      <p>Status: <b>{label(r.status)}</b></p>
      {kind === 'order' ? (
        <>
          <ul className="text-sm text-slate-300">{r.items.map((i) => <li key={i.id}>{i.qty} × {i.name}{i.install ? ' + installation' : ''} ({inr(i.unit_price)}){i.warranty && ` · Warranty: ${i.warranty}`}</li>)}</ul>
          <p className="font-bold">Total {inr(r.total)}</p>
        </>
      ) : (
        <>
          <p className="text-sm text-slate-300">{r.brand} {r.model} · {r.issue}</p>
          {r.quote && <p className="font-bold">Quoted price {inr(r.quote)}</p>}
        </>
      )}
      <ol className="border-l-2 border-teal pl-4 text-sm">
        {r.events.map((e, i) => <li key={i} className="mb-2"><b>{label(e.status)}</b> · {new Date(`${e.created_at.replace(' ', 'T')}Z`).toLocaleString('en-IN')}{e.note && <><br />{e.note}</>}</li>)}
      </ol>
    </div>
  );
}

export function Wishlist() {
  const { user, wishIds } = useStore();
  const list = useApi(user ? '/wishlist' : null);
  if (user === null) return <><Title sub="Sign in to save products and see them on any device.">Wishlist</Title><Link className="btn btn-primary" to="/login?next=/wishlist">Sign in</Link></>;
  const items = list.data?.filter((p) => wishIds.includes(p.id));
  return (
    <>
      <Title>Wishlist</Title>
      <State loading={user === undefined || list.loading} error={list.error} empty={items?.length === 0} emptyText="You have not saved anything yet." />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{items?.map((p) => <ProductCard key={p.id} p={p} />)}</div>
    </>
  );
}

const serviceArt = (name) => [[/display|screen/i, 'display'], [/battery/i, 'battery'], [/charg|port/i, 'port'], [/speaker|mic/i, 'audio'], [/software/i, 'software']].find(([re]) => re.test(name))?.[1] || 'repair';

export function Repairs() {
  const { user, settings } = useStore();
  const services = useApi('/repair-services');
  const brands = useApi('/brands');
  const [done, setDone] = useState(null);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  if (done) return <><Title sub="Save this reference number to track your repair.">Repair booked</Title><Record r={done} kind="repair" /><button className="btn btn-ghost mt-4" onClick={() => setDone(null)}>Book another</button></>;
  const wa = waLink(settings, 'I want to book a mobile repair.');
  return (
    <>
      <Title sub="Back up your data before handing in your phone. The final price is confirmed after inspection.">Repair services and booking</Title>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <State loading={services.loading} error={services.error} />
          {services.data?.map((s) => (
            <div key={s.id} className="card flex items-center gap-4 !p-4">
              <img src={`/art/${serviceArt(s.name)}.svg`} alt="" className="h-20 w-20 shrink-0 rounded-xl" />
              <div>
              <h3 className="font-bold">{s.name}</h3>
              {s.description && <p className="text-sm text-slate-400">{s.description}</p>}
              <p className="text-sm text-cyan">{s.price_from ? `From ${inr(s.price_from)}` : 'Price after inspection'}{s.duration && ` · ${s.duration}`}</p>
              </div>
            </div>
          ))}
          {wa && <a className="btn bg-teal text-navy" href={wa} target="_blank" rel="noreferrer">Book on WhatsApp</a>}
        </div>
        <div className="card">
          <Form multipart submit="Book repair" onSubmit={async (fd) => setDone(await api('/repairs', { method: 'POST', body: fd }))}>
            {(e) => (
              <>
                <Field name="name" label="Name" errors={e} required defaultValue={user?.name || ''} />
                <Field name="phone" label="Mobile number" type="tel" errors={e} required defaultValue={user?.phone || ''} />
                <Field name="brand" label="Phone brand" errors={e} required list="brand-list" />
                <datalist id="brand-list">{brands.data?.map((b) => <option key={b.id} value={b.name} />)}</datalist>
                <Field name="model" label="Phone model" errors={e} required />
                <Field name="service_id" label="Service" type="select" errors={e} options={[['', 'Not sure'], ...(services.data || []).map((s) => [s.id, s.name])]} />
                <Field name="issue" label="What is wrong?" type="textarea" errors={e} required />
                <Field name="preferred_date" label="Preferred date" type="date" errors={e} required min={today} />
                <Field name="image" label="Photo of the damage (optional)" type="file" accept="image/png,image/jpeg,image/webp" errors={e} hint="PNG, JPG or WEBP, up to 3 MB. Only our staff can see it." />
              </>
            )}
          </Form>
        </div>
      </div>
    </>
  );
}

export function Track() {
  const [kind, setKind] = useState('order');
  const [result, setResult] = useState(null);
  return (
    <>
      <Title sub="Enter your reference number and the mobile number you used.">Track an order or repair</Title>
      <div className="mb-4 flex gap-2">
        {['order', 'repair'].map((k) => <button key={k} className={`btn ${kind === k ? 'btn-primary' : 'btn-ghost'}`} onClick={() => { setKind(k); setResult(null); }}>{label(k)}</button>)}
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="card">
          <Form key={kind} submit="Track" onSubmit={async (v) => { setResult(null); setResult(await api(`/track/${kind}`, { method: 'POST', body: v })); }}>
            {(e) => <><Field name="number" label={`${label(kind)} number`} errors={e} required placeholder={kind === 'order' ? 'ORD-XXXXXXXXXX' : 'REP-XXXXXXXXXX'} /><Field name="phone" label="Mobile number" type="tel" errors={e} required /></>}
          </Form>
        </div>
        {result && <Record r={result} kind={kind} />}
      </div>
    </>
  );
}

export function Login() {
  const { user, setUser } = useStore();
  const [mode, setMode] = useState('login');
  const nav = useNavigate();
  const [params] = useSearchParams();
  // Only same-site paths are accepted as a return address.
  const next = /^\/(?![\/\\])/.test(params.get('next') || '') ? params.get('next') : '/account';
  if (user) return <Navigate to={next} replace />;
  return (
    <div className="mx-auto max-w-md">
      <Title>{mode === 'login' ? 'Sign in' : 'Create account'}</Title>
      <div className="card">
        <Form key={mode} submit={mode === 'login' ? 'Sign in' : 'Create account'} onSubmit={async (v) => { const d = await api(`/auth/${mode}`, { method: 'POST', body: v }); setUser(d.user); nav(next, { replace: true }); }}>
          {(e) => (
            <>
              {mode === 'register' && <><Field name="name" label="Name" errors={e} required autoComplete="name" /><Field name="phone" label="Mobile number" type="tel" errors={e} /></>}
              <Field name="email" label="Email" type="email" errors={e} required autoComplete="email" />
              <Field name="password" label="Password" type="password" errors={e} required autoComplete={mode === 'login' ? 'current-password' : 'new-password'} hint={mode === 'register' ? 'At least 8 characters' : undefined} />
            </>
          )}
        </Form>
        <button className="mt-4 cursor-pointer text-sm text-cyan" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>{mode === 'login' ? 'New here? Create an account' : 'Have an account? Sign in'}</button>
      </div>
    </div>
  );
}

export function Account() {
  const { user, setUser } = useStore();
  const orders = useApi(user ? '/account/orders' : null);
  const repairs = useApi(user ? '/account/repairs' : null);
  const [saved, setSaved] = useState(false);
  if (user === undefined) return <State loading />;
  if (!user) return <Navigate to="/login" replace />;
  return (
    <div className="space-y-8">
      <Title sub={user.email}>Hello, {user.name}</Title>
      <button className="btn btn-ghost" onClick={async () => { await api('/auth/logout', { method: 'POST' }); setUser(null); }}>Sign out</button>
      <section><h2 className="mb-3 text-xl font-bold">My orders</h2><State loading={orders.loading} error={orders.error} empty={orders.data?.length === 0} /><div className="grid gap-3 md:grid-cols-2">{orders.data?.map((o) => <Record key={o.id} r={o} kind="order" />)}</div></section>
      <section><h2 className="mb-3 text-xl font-bold">My repairs</h2><State loading={repairs.loading} error={repairs.error} empty={repairs.data?.length === 0} /><div className="grid gap-3 md:grid-cols-2">{repairs.data?.map((r) => <Record key={r.id} r={r} kind="repair" />)}</div></section>
      <section className="card max-w-md">
        <h2 className="mb-3 text-xl font-bold">Change password</h2>
        <Form submit="Update password" onSubmit={async (v, form) => { setSaved(false); await api('/auth/password', { method: 'POST', body: v }); form.reset(); setSaved(true); }}>
          {(e) => <><Field name="current" label="Current password" type="password" errors={e} required /><Field name="password" label="New password" type="password" errors={e} required hint="At least 8 characters" />{saved && <p className="text-sm text-teal">Password updated.</p>}</>}
        </Form>
      </section>
    </div>
  );
}

export function Contact() {
  const { settings: s } = useStore();
  const wa = waLink(s, `Hello ${s.business_name}`);
  const rows = [['Phone', s.phone, s.phone && `tel:${s.phone}`], ['Email', s.email, s.email && `mailto:${s.email}`], ['Address', s.address], ['Opening hours', s.hours]].filter((r) => r[1]);
  return (
    <div className="space-y-4">
      <Title>Contact us</Title>
      <div className="card space-y-2">
        {rows.map(([k, v, href]) => <p key={k}><b>{k}:</b> {href ? <a className="text-cyan" href={href}>{v}</a> : v}</p>)}
        {!rows.length && <p className="text-slate-400">Contact details will be published here soon.</p>}
        <div className="flex flex-wrap gap-3 pt-2">
          {wa && <a className="btn bg-teal text-navy" href={wa} target="_blank" rel="noreferrer">WhatsApp</a>}
          {s.map_url && <a className="btn btn-ghost" href={s.map_url} target="_blank" rel="noreferrer">Open map</a>}
        </div>
      </div>
      {s.warranty_policy && <section className="card"><h2 className="font-bold">Warranty policy</h2><p className="whitespace-pre-line text-slate-300">{s.warranty_policy}</p></section>}
      {s.returns_policy && <section className="card"><h2 className="font-bold">Returns policy</h2><p className="whitespace-pre-line text-slate-300">{s.returns_policy}</p></section>}
    </div>
  );
}
