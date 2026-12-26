import { useState } from 'react';
import { Link, NavLink, Route, Routes, Navigate } from 'react-router-dom';
import { api, useApi, useStore, inr, label, Field, Form, State, Title } from '../lib.jsx';

const TABS = [['', 'Dashboard'], ['orders', 'Orders'], ['repairs', 'Repairs'], ['inventory', 'Inventory'], ['products', 'Products'], ['displays', 'Displays'], ['brands', 'Brands'], ['models', 'Models'], ['categories', 'Categories'], ['services', 'Repair services'], ['customers', 'Customers'], ['settings', 'Settings']];

export default function Admin() {
  const { user } = useStore();
  if (user === undefined) return <State loading />;
  if (!user) return <Navigate to="/login?next=/admin" replace />;
  if (user.role !== 'admin') return <><Title>Not allowed</Title><Link to="/" className="btn btn-primary">Go home</Link></>;
  return (
    <>
      <nav className="mb-6 flex gap-2 overflow-x-auto pb-2">
        {TABS.map(([p, t]) => <NavLink key={p} to={`/admin/${p}`} end className={({ isActive }) => `btn whitespace-nowrap !py-1.5 text-sm ${isActive ? 'btn-primary' : 'btn-ghost'}`}>{t}</NavLink>)}
      </nav>
      <Routes>
        <Route index element={<Dashboard />} />
        <Route path="orders" element={<Orders />} />
        <Route path="repairs" element={<RepairsAdmin />} />
        <Route path="inventory" element={<Inventory />} />
        <Route path="products" element={<Products />} />
        <Route path="displays" element={<Displays />} />
        <Route path="brands" element={<Crud key="brands" title="Brands" path="brands" fields={[['name', 'Brand name', { required: true }], ['active', 'Active', { type: 'checkbox', init: 1 }]]} />} />
        <Route path="models" element={<Models />} />
        <Route path="categories" element={<Crud key="categories" title="Categories" path="categories" fields={[['name', 'Name', { required: true }], ['slug', 'URL slug', { required: true, hint: 'lowercase-with-hyphens' }], ['description', 'Description', {}], ['sort', 'Sort order', { type: 'number', init: 0 }]]} />} />
        <Route path="services" element={<Crud key="services" title="Repair services" path="repair-services" fields={[['name', 'Service', { required: true }], ['description', 'Description', { type: 'textarea' }], ['price_from', 'Starting price ₹ (blank = after inspection)', { type: 'number' }], ['duration', 'Typical time', {}], ['active', 'Active', { type: 'checkbox', init: 1 }]]} />} />
        <Route path="customers" element={<Customers />} />
        <Route path="settings" element={<Settings />} />
      </Routes>
    </>
  );
}

function Dashboard() {
  const { data, loading, error } = useApi('/admin/stats');
  const { settings } = useStore();
  if (!data) return <State loading={loading} error={error} />;
  const cards = [['Open orders', data.orders_open, 'orders'], ['Open repairs', data.repairs_open, 'repairs'], ['Completed sales', inr(data.completed_sales), 'orders'], ['Customers', data.customers, 'customers'], ['Low stock (3 or fewer)', data.low_stock, 'inventory']];
  const todo = [!settings.logo && 'Upload your logo', !settings.whatsapp && 'Add your WhatsApp number', !settings.phone && 'Add your phone number', !settings.address && 'Add your address', !settings.warranty_policy && 'Write your warranty policy'].filter(Boolean);
  return (
    <div className="space-y-4">
      {(todo.length > 0 || data.demo_items > 0) && (
        <div className="card border-orange/60">
          <h2 className="font-bold text-orange">Before launch</h2>
          <ul className="list-disc pl-5 text-sm">{todo.map((t) => <li key={t}><Link className="underline" to="/admin/settings">{t}</Link></li>)}{data.demo_items > 0 && <li>Delete or deactivate {data.demo_items} demo items in Products and Displays</li>}</ul>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">{cards.map(([t, v, to]) => <Link key={t} to={`/admin/${to}`} className="card hover:border-cyan"><p className="text-sm text-slate-400">{t}</p><p className="text-2xl font-black">{v}</p></Link>)}</div>
    </div>
  );
}

/* Generic list + create/edit/delete screen. fields: [name, label, {type, required, options, init, hint}] */
function Crud({ title, path, fields, image, describe = (r) => r.name }) {
  const list = useApi(`/admin/${path}`);
  const [editing, setEditing] = useState(null);
  const [filter, setFilter] = useState('');
  const [error, setError] = useState('');
  const save = async (fd) => {
    await api(`/admin/${path}${editing.id ? `/${editing.id}` : ''}`, { method: editing.id ? 'PUT' : 'POST', body: fd });
    setEditing(null); list.reload();
  };
  const remove = async (r) => {
    if (!window.confirm(`Delete "${describe(r)}"?`)) return;
    setError('');
    try { await api(`/admin/${path}/${r.id}`, { method: 'DELETE' }); list.reload(); } catch (e) { setError(e.message); }
  };
  const rows = list.data?.filter((r) => String(describe(r)).toLowerCase().includes(filter.toLowerCase()));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-black">{title}</h1>
        <button className="btn btn-primary !py-2" onClick={() => setEditing({})}>Add new</button>
      </div>
      {editing && (
        <div className="card">
          <Form multipart key={editing.id || 'new'} submit={editing.id ? 'Save changes' : 'Create'} onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            {(e) => (
              <>
                {fields.map(([name, text, o]) => {
                  const value = editing.id ? editing[name] ?? '' : o.init ?? '';
                  const extra = o.type === 'checkbox' ? { defaultChecked: !!value } : { defaultValue: value };
                  return <Field key={name} name={name} label={text} errors={e} type={o.type} options={o.options} required={o.required} hint={o.hint} {...extra} />;
                })}
                {image && <Field name="image" label="Image" type="file" accept="image/png,image/jpeg,image/webp" errors={e} hint={editing.image ? 'Leave empty to keep the current image' : 'PNG, JPG or WEBP, up to 3 MB'} />}
                <button type="button" className="btn btn-ghost justify-self-start sm:col-span-2" onClick={() => setEditing(null)}>Cancel</button>
              </>
            )}
          </Form>
        </div>
      )}
      <input aria-label="Filter list" placeholder="Filter…" value={filter} onChange={(e) => setFilter(e.target.value)} />
      {error && <p role="alert" className="text-orange">{error}</p>}
      <State loading={list.loading && !list.data} error={list.error} empty={rows?.length === 0} />
      {rows?.length > 100 && <p className="text-sm text-slate-400">Showing 100 of {rows.length}. Type in the filter box to find others.</p>}
      {rows?.slice(0, 100).map((r) => (
        <div key={r.id} className="card flex flex-wrap items-center gap-3 !p-3">
          {r.image && <img src={r.image} alt="" className="h-12 w-12 rounded bg-white object-contain" />}
          <span className="min-w-0 flex-1">{describe(r)} {r.active === 0 && <em className="text-orange">(inactive)</em>}</span>
          <button className="btn btn-ghost !py-1 text-sm" onClick={() => { setEditing(r); window.scrollTo(0, 0); }}>Edit</button>
          <button className="btn btn-ghost !py-1 text-sm text-magenta" onClick={() => remove(r)}>Delete</button>
        </div>
      ))}
    </div>
  );
}

function Products() {
  const cats = useApi('/categories');
  if (!cats.data) return <State loading={cats.loading} error={cats.error} />;
  return <Crud title="Products" path="products" image describe={(r) => `${r.name} · ${inr(r.price)} · stock ${r.stock}`} fields={[
    ['name', 'Product name', { required: true }], ['category_id', 'Category', { type: 'select', required: true, options: cats.data.map((c) => [c.id, c.name]) }],
    ['price', 'Selling price ₹ (blank = on request)', { type: 'number' }], ['mrp', 'MRP ₹', { type: 'number' }], ['stock', 'Stock', { type: 'number', init: 0 }],
    ['warranty', 'Warranty', { hint: 'Only what you actually offer' }], ['compatibility', 'Compatible models', { type: 'textarea', hint: 'List only models you have checked' }], ['description', 'Description', { type: 'textarea' }],
    ['featured', 'Show on homepage', { type: 'checkbox' }], ['demo', 'Demo data', { type: 'checkbox' }], ['active', 'Active', { type: 'checkbox', init: 1 }]]} />;
}

function useModelOptions() {
  const brands = useApi('/admin/brands'), models = useApi('/admin/models');
  const brandName = Object.fromEntries((brands.data || []).map((b) => [b.id, b.name]));
  return { ready: brands.data && models.data, brands: brands.data, brandName, models: models.data };
}

function Models() {
  const { ready, brands, brandName } = useModelOptions();
  if (!ready) return <State loading />;
  return <Crud title="Phone models" path="models" describe={(r) => `${brandName[r.brand_id]} ${r.name}`} fields={[
    ['brand_id', 'Brand', { type: 'select', required: true, options: brands.map((b) => [b.id, b.name]) }], ['name', 'Model name', { required: true }], ['active', 'Active', { type: 'checkbox', init: 1 }]]} />;
}

function Displays() {
  const { ready, brandName, models } = useModelOptions();
  const meta = useApi('/admin/meta');
  if (!ready || !meta.data) return <State loading />;
  if (!models.length) return <><p className="mb-3">Add a phone model first.</p><Link className="btn btn-primary" to="/admin/models">Add models</Link></>;
  const modelName = Object.fromEntries(models.map((m) => [m.id, `${brandName[m.brand_id]} ${m.name}`]));
  return <Crud title="Display listings" path="displays" image describe={(r) => `${modelName[r.model_id]} · ${r.quality} · ${inr(r.price)} · stock ${r.stock}`} fields={[
    ['model_id', 'Phone model', { type: 'select', required: true, options: models.map((m) => [m.id, modelName[m.id]]).sort((x, y) => x[1].localeCompare(y[1], 'en', { numeric: true })) }],
    ['quality', 'Display quality', { type: 'select', required: true, init: 'Aftermarket LCD (In-Cell)', options: meta.data.qualities.map((q) => [q, q]) }],
    ['price', 'Price ₹ (blank = on request)', { type: 'number' }], ['stock', 'Stock', { type: 'number', init: 0 }], ['warranty', 'Warranty', { hint: 'Only what you actually offer' }],
    ['install_fee', 'Installation fee ₹ (blank = ask)', { type: 'number' }], ['description', 'Description', { type: 'textarea' }],
    ['install_available', 'Installation offered', { type: 'checkbox', init: 1 }], ['original_verified', 'I hold supplier proof that this part is original', { type: 'checkbox' }],
    ['demo', 'Demo data', { type: 'checkbox' }], ['active', 'Active', { type: 'checkbox', init: 1 }]]} />;
}

function Orders() {
  const list = useApi('/admin/orders');
  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-black">Orders</h1>
      <State loading={list.loading && !list.data} error={list.error} empty={list.data?.length === 0} />
      {list.data?.map((o) => (
        <div key={o.id} className="card space-y-2">
          <p><b className="text-cyan">{o.number}</b> · {label(o.status)} · {inr(o.total)}</p>
          <p className="text-sm">{o.name} · <a className="text-cyan" href={`tel:${o.phone}`}>{o.phone}</a> · {o.fulfilment}{o.address && ` · ${o.address} ${o.pincode}`}</p>
          <ul className="text-sm text-slate-400">{o.items.map((i) => <li key={i.id}>{i.qty} × {i.name}{i.install ? ' + installation' : ''}</li>)}</ul>
          {o.notes && <p className="text-sm">Note: {o.notes}</p>}
          {o.next.length > 0 && (
            <Form key={o.status} submit="Update status" className="grid items-end gap-2 sm:grid-cols-3" onSubmit={async (v) => { await api(`/admin/orders/${o.id}/status`, { method: 'PUT', body: v }); list.reload(); }}>
              {(e) => <><Field name="status" label="New status" type="select" errors={e} options={o.next.map((s) => [s, label(s)])} /><Field name="note" label="Note to customer" errors={e} /></>}
            </Form>
          )}
        </div>
      ))}
    </div>
  );
}

function RepairsAdmin() {
  const list = useApi('/admin/repairs');
  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-black">Repairs</h1>
      <State loading={list.loading && !list.data} error={list.error} empty={list.data?.length === 0} />
      {list.data?.map((r) => (
        <div key={r.id} className="card space-y-2">
          <p><b className="text-cyan">{r.number}</b> · {label(r.status)}{r.quote && ` · quoted ${inr(r.quote)}`}</p>
          <p className="text-sm">{r.name} · <a className="text-cyan" href={`tel:${r.phone}`}>{r.phone}</a> · {r.brand} {r.model} · {r.service || 'Not sure'} · for {r.preferred_date}</p>
          <p className="text-sm text-slate-400">{r.issue}</p>
          {r.photo && <a className="text-sm text-magenta underline" href={r.photo} target="_blank" rel="noreferrer">View photo</a>}
          {r.next.length > 0 && (
            <Form key={`${r.status}${r.quote}`} submit="Save update" className="grid items-end gap-2 sm:grid-cols-4" onSubmit={async (v) => { await api(`/admin/repairs/${r.id}/status`, { method: 'PUT', body: v }); list.reload(); }}>
              {(e) => <><Field name="status" label="Status" type="select" errors={e} options={[['', `Keep ${label(r.status)}`], ...r.next.map((s) => [s, label(s)])]} /><Field name="quote" label="Quote ₹" type="number" errors={e} defaultValue={r.quote || ''} /><Field name="note" label="Note to customer" errors={e} /></>}
            </Form>
          )}
        </div>
      ))}
    </div>
  );
}

function Inventory() {
  const inv = useApi('/admin/inventory');
  if (!inv.data) return <State loading={inv.loading} error={inv.error} />;
  const { items, log } = inv.data;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-black">Inventory</h1>
      <div className="card">
        <h2 className="mb-3 font-bold">Adjust stock</h2>
        <Form submit="Apply" className="grid items-end gap-3 sm:grid-cols-2" onSubmit={async (v, form) => {
          const [kind, id] = v.item.split(':');
          await api('/admin/inventory/adjust', { method: 'POST', body: { kind, id, change: v.change, reason: v.reason } });
          form.reset(); inv.reload();
        }}>
          {(e) => <><Field name="item" label="Item" type="select" errors={e} options={items.map((i) => [`${i.kind}:${i.id}`, `${i.name} (${i.stock})`])} /><Field name="change" label="Change (+ received, − removed)" type="number" errors={e} required /><Field name="reason" label="Reason" errors={e} required /></>}
        </Form>
      </div>
      <div className="card text-sm"><h2 className="mb-2 font-bold">Stock levels</h2>{items.map((i) => <p key={i.kind + i.id} className={i.stock <= 3 ? 'text-orange' : ''}>{i.stock} · {i.name}</p>)}</div>
      <div className="card text-sm"><h2 className="mb-2 font-bold">Recent movements</h2>{log.map((l) => <p key={l.id}>{l.change > 0 ? '+' : ''}{l.change} · {l.kind} #{l.ref_id} · {l.reason}</p>)}{!log.length && <p className="text-slate-400">None yet.</p>}</div>
    </div>
  );
}

function Customers() {
  const list = useApi('/admin/customers');
  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-black">Customers</h1>
      <State loading={list.loading} error={list.error} empty={list.data?.length === 0} />
      {list.data?.map((c) => <div key={c.id} className="card !p-3 text-sm">{c.name} · {c.email} {c.phone && `· ${c.phone}`}</div>)}
    </div>
  );
}

function Settings() {
  const { settings: s, loadSettings } = useStore();
  const [saved, setSaved] = useState(false);
  if (s.tagline === undefined) return <State loading />;
  const F = (e, name, text, extra = {}) => <Field name={name} label={text} errors={e} defaultValue={s[name]} {...extra} />;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-black">Business settings</h1>
      <div className="card">
        <Form multipart submit="Save settings" onSubmit={async (fd) => { setSaved(false); await api('/admin/settings', { method: 'PUT', body: fd }); await loadSettings(); setSaved(true); }}>
          {(e) => (
            <>
              <Field name="image" label="Official logo" type="file" accept="image/png,image/jpeg,image/webp" errors={e} hint="Shown exactly as uploaded: never cropped, recoloured or redrawn." />
              {s.logo && <img src={s.logo} alt="Current logo" className="max-h-24" />}
              {F(e, 'business_name', 'Business name')}{F(e, 'tagline', 'Tagline')}{F(e, 'phone', 'Phone')}
              {F(e, 'whatsapp', 'WhatsApp number', { hint: 'Country code and number, digits only' })}
              {F(e, 'email', 'Email')}{F(e, 'address', 'Address', { type: 'textarea' })}{F(e, 'hours', 'Opening hours')}{F(e, 'map_url', 'Map link (https)')}{F(e, 'gstin', 'GSTIN')}
              <Field name="delivery_enabled" label="Offer delivery" type="checkbox" errors={e} defaultChecked={s.delivery_enabled === '1'} />
              {F(e, 'delivery_fee', 'Delivery fee ₹', { type: 'number' })}
              {F(e, 'warranty_policy', 'Warranty policy', { type: 'textarea' })}{F(e, 'returns_policy', 'Returns policy', { type: 'textarea' })}
              {saved && <p className="text-teal">Settings saved.</p>}
            </>
          )}
        </Form>
      </div>
    </div>
  );
}
