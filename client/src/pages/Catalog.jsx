import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useApi, useStore, inr, waLink, State, Title } from '../lib.jsx';
import { artFor } from '../art.js';

const ACCENTS = ['border-t-cyan', 'border-t-electric', 'border-t-magenta', 'border-t-teal', 'border-t-orange', 'border-t-cyan'];

// A photo uploaded in Admin always wins. Otherwise show our own drawing, labelled so nobody takes it for the product.
function Picture({ item, alt }) {
  if (item.image) return <img src={item.image} alt={alt} loading="lazy" className="aspect-square w-full rounded-xl bg-white object-contain" />;
  return (
    <div className="relative">
      <img src={item.quality ? '/art/display.svg' : artFor(item.name, item.category)} alt="" loading="lazy" className="aspect-square w-full rounded-xl" />
      <span className="absolute bottom-1.5 right-2 text-[10px] text-slate-300">Illustration</span>
    </div>
  );
}
const Demo = ({ item }) => (item.demo ? <span className="self-start rounded bg-orange px-1.5 py-0.5 text-[10px] font-bold text-navy">DEMO DATA</span> : null);
const Stock = ({ n }) => <p className={`text-xs ${n > 0 ? 'text-teal' : 'text-orange'}`}>{n > 3 ? 'In stock' : n > 0 ? `Only ${n} left` : 'Out of stock'}</p>;

function Enquire({ text }) {
  const { settings } = useStore();
  const href = waLink(settings, text);
  return href
    ? <a className="btn btn-ghost !py-2 text-sm" href={href} target="_blank" rel="noreferrer">Order on WhatsApp</a>
    : <Link className="btn btn-ghost !py-2 text-sm" to="/contact">Contact to order</Link>;
}

const phoneName = (brand = '', model = '') => (model.toLowerCase().startsWith(brand.toLowerCase()) ? model : `${brand} ${model}`);
const needsModel = (p) => /cover|pouch/i.test(p.category_slug) && !p.compatibility;

function ModelPicker({ product }) {
  const { addToCart } = useStore();
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const brands = useApi('/brands');
  const models = useApi(brand ? `/brands/${brand}/models` : null);
  const phone = [brands.data?.find((b) => String(b.id) === brand)?.name, models.data?.find((m) => String(m.id) === model)?.name];
  return (
    <div className="card space-y-3">
      <p className="font-bold">Choose your phone</p>
      <select aria-label="Mobile brand" value={brand} onChange={(e) => { setBrand(e.target.value); setModel(''); }}>
        <option value="">Select brand</option>{brands.data?.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
      </select>
      <select aria-label="Phone model" value={model} disabled={!brand} onChange={(e) => setModel(e.target.value)}>
        <option value="">Select model</option>{models.data?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>
      <p className="text-xs text-slate-400">We will confirm that we have it for your model before you collect it.</p>
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-primary" disabled={!model || !product.price || product.stock < 1} onClick={() => addToCart({ kind: 'product', id: product.id, install: 0, model_id: Number(model) })}>Add to cart</button>
        {model && <Enquire text={`Do you have ${product.name} for ${phoneName(...phone)}? (product #${product.id})`} />}
      </div>
    </div>
  );
}

export function ProductCard({ p }) {
  const { addToCart, wishIds, toggleWish } = useStore();
  const saved = wishIds.includes(p.id);
  return (
    <article className="card flex flex-col gap-3 !p-3">
      <Link to={`/product/${p.id}`}><Picture item={p} alt={p.name} /></Link>
      <div className="flex items-start justify-between gap-2">
        <Link to={`/product/${p.id}`} className="text-sm font-semibold hover:text-cyan">{p.name}</Link>
        <button onClick={() => toggleWish(p.id)} aria-pressed={saved} aria-label={saved ? 'Remove from wishlist' : 'Add to wishlist'} className="cursor-pointer text-xl text-magenta">{saved ? '♥' : '♡'}</button>
      </div>
      <Demo item={p} />
      <p className="font-bold">{inr(p.price)} {p.mrp > p.price && p.price && <s className="text-xs font-normal text-slate-500">{inr(p.mrp)}</s>}</p>
      <Stock n={p.stock} />
      {needsModel(p)
        ? <Link className="btn btn-primary mt-auto !py-2 text-sm" to={`/product/${p.id}`}>Choose your model</Link>
        : <button className="btn btn-primary mt-auto !py-2 text-sm" disabled={!p.price || p.stock < 1} onClick={() => addToCart({ kind: 'product', id: p.id, install: 0 })}>Add to cart</button>}
    </article>
  );
}
const Grid = ({ items }) => <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">{items.map((p) => <ProductCard key={p.id} p={p} />)}</div>;

export function Home() {
  const { settings } = useStore();
  const cats = useApi('/categories');
  const featured = useApi('/products?featured=1');
  return (
    <div className="space-y-14">
      <section className="relative flex flex-col overflow-hidden rounded-3xl border border-white/10 bg-panel md:min-h-[36rem] md:justify-center">
        <div role="img" aria-label="Global Telecom emblem with a map of India" className="h-96 bg-cover bg-center md:absolute md:inset-y-0 md:right-0 md:h-auto md:w-1/2" style={{ backgroundImage: 'url(/hero.jpg)' }} />
        <div className="pointer-events-none absolute inset-y-0 left-1/2 hidden w-24 bg-linear-to-r from-panel to-transparent md:block" />
        <div className="relative px-6 py-10 sm:px-12 md:w-1/2 md:pr-4">
          <p className="mb-3 font-semibold text-orange">{settings.business_name}</p>
          <h1 className="text-4xl font-black leading-tight sm:text-5xl">Your phone,<br /><span className="gradient-text">fixed and fitted out.</span></h1>
          <p className="mt-4 text-slate-300">{settings.tagline}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/find-mobile-display" className="btn btn-primary">Find your display</Link>
            <Link to="/repairs" className="btn bg-magenta text-white hover:brightness-110">Book a repair</Link>
            <Link to="/shop" className="btn btn-ghost">Shop accessories</Link>
          </div>
        </div>
      </section>
      <section>
        <h2 className="mb-4 text-2xl font-bold">Shop by category</h2>
        <State loading={cats.loading} error={cats.error} empty={cats.data?.length === 0} />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {cats.data?.map((c, i) => (
            <Link key={c.id} to={`/shop?category=${c.slug}`} className={`card group border-t-4 !p-3 font-semibold hover:bg-white/5 ${ACCENTS[i % 6]}`}><img src={artFor(c.name, c.slug)} alt="" className="mb-3 aspect-[4/3] w-full rounded-xl object-cover transition group-hover:scale-105" />{c.name}<span className="mt-2 block text-sm font-normal text-slate-400">Browse →</span></Link>
          ))}
        </div>
      </section>
      {featured.data?.length > 0 && <section><h2 className="mb-4 text-2xl font-bold">Featured</h2><Grid items={featured.data} /></section>}
      <section className="grid gap-4 md:grid-cols-3">
        {[['Check before you buy', 'Display quality, price, stock and warranty are listed for each option.', '/find-mobile-display'],
          ['Book a repair', 'Tell us the fault and pick a date. You get a reference number to track it.', '/repairs'],
          ['Track anytime', 'Follow your order or repair with your reference and phone number.', '/track']].map(([t, d, to]) => (
          <Link key={t} to={to} className="card hover:border-cyan"><h3 className="font-bold text-cyan">{t}</h3><p className="mt-2 text-sm text-slate-400">{d}</p></Link>
        ))}
      </section>
    </div>
  );
}

export function Shop() {
  const [params, setParams] = useSearchParams();
  const cats = useApi('/categories');
  const [q, setQ] = useState(params.get('q') || '');
  const set = (k, v) => { const n = new URLSearchParams(params); v ? n.set(k, v) : n.delete(k); setParams(n, { replace: true }); };
  useEffect(() => setQ(params.get('q') || ''), [params]);
  const list = useApi(`/products?${params.toString()}`);
  return (
    <>
      <Title sub="Covers, glass, chargers, cables, skins, earphones and adapters.">Accessories</Title>
      <div className="mb-6 grid gap-3 sm:grid-cols-4">
        <form className="flex gap-2 sm:col-span-2" onSubmit={(e) => { e.preventDefault(); set('q', q.trim()); }}>
          <input aria-label="Search products" placeholder="Search by name or phone model" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn btn-primary !py-2">Search</button>
        </form>
        <select aria-label="Category" value={params.get('category') || ''} onChange={(e) => set('category', e.target.value)}>
          <option value="">All categories</option>{cats.data?.map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}
        </select>
        <select aria-label="Sort" value={params.get('sort') || ''} onChange={(e) => set('sort', e.target.value)}>
          <option value="">Newest</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option><option value="name">Name</option>
        </select>
      </div>
      <State loading={list.loading} error={list.error} empty={list.data?.length === 0} emptyText="No products found. Try another search, or ask us on WhatsApp." />
      {list.data && <Grid items={list.data} />}
    </>
  );
}

export function Product() {
  const { id } = useParams();
  const { data: p, loading, error } = useApi(`/products/${id}`);
  const { addToCart, toggleWish, wishIds } = useStore();
  if (!p) return <State loading={loading} error={error} />;
  return (
    <div className="grid gap-8 md:grid-cols-2">
      <Picture item={p} alt={p.name} />
      <div className="space-y-4">
        <Link to={`/shop?category=${p.category_slug}`} className="text-sm text-cyan">{p.category}</Link>
        <Title>{p.name}</Title>
        <Demo item={p} />
        <p className="text-2xl font-bold">{inr(p.price)}</p>
        <Stock n={p.stock} />
        <p className="whitespace-pre-line text-slate-300">{p.description}</p>
        {p.compatibility && <p><b>Compatibility:</b> {p.compatibility}</p>}
        <p><b>Warranty:</b> {p.warranty || 'Not specified. Please confirm with the store.'}</p>
        {needsModel(p) && <ModelPicker key={p.id} product={p} />}
        <div className="flex flex-wrap gap-3">
          {!needsModel(p) && <button className="btn btn-primary" disabled={!p.price || p.stock < 1} onClick={() => addToCart({ kind: 'product', id: p.id, install: 0 })}>Add to cart</button>}
          <button className="btn btn-ghost" onClick={() => toggleWish(p.id)}>{wishIds.includes(p.id) ? 'Remove from wishlist' : 'Add to wishlist'}</button>
          {!needsModel(p) && <Enquire text={`I want to order: ${p.name} (product #${p.id}), ${inr(p.price)}`} />}
        </div>
      </div>
    </div>
  );
}

function DisplayOption({ d }) {
  const { addToCart } = useStore();
  const canInstall = d.install_available && d.install_fee !== null;
  const [install, setInstall] = useState(false);
  return (
    <article className="card flex flex-col gap-3">
      <Picture item={d} alt={`${d.brand} ${d.model} ${d.quality} display`} />
      <h3 className="text-lg font-bold text-cyan">{d.quality}</h3>
      <Demo item={d} />
      <p className="text-sm text-slate-400">{d.description}</p>
      <p className="text-2xl font-black">{inr(d.price)}</p>
      <Stock n={d.stock} />
      <p className="text-sm"><b>Warranty:</b> {d.warranty || 'Not specified. Please confirm with the store.'}</p>
      {canInstall ? (
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={install} onChange={(e) => setInstall(e.target.checked)} /> Add installation ({d.install_fee ? inr(d.install_fee) : 'no extra charge'})</label>
      ) : <p className="text-sm text-slate-400">{d.install_available ? 'Installation available. Ask us for the charge.' : 'Part only. Installation not offered.'}</p>}
      <div className="mt-auto flex flex-wrap gap-2">
        <button className="btn btn-primary !py-2 text-sm" disabled={!d.price || d.stock < 1} onClick={() => addToCart({ kind: 'display', id: d.id, install: install ? 1 : 0 })}>Add to cart</button>
        <Enquire text={`I need a display for ${phoneName(d.brand, d.model)}: ${d.quality}, ${inr(d.price)}${install ? ', with installation' : ''}`} />
      </div>
    </article>
  );
}

export function FindDisplay() {
  const [params, setParams] = useSearchParams();
  const brand = params.get('brand') || '', model = params.get('model') || '';
  const brands = useApi('/brands');
  const models = useApi(brand ? `/brands/${encodeURIComponent(brand)}/models` : null);
  const displays = useApi(model ? `/models/${encodeURIComponent(model)}/displays` : null);
  return (
    <>
      <Title sub="Choose your brand, then your exact model. Check the model number in your phone's About section.">Find your mobile display</Title>
      <div className="card mb-6 grid gap-4 sm:grid-cols-2">
        <label className="text-sm">1. Mobile brand
          <select value={brand} onChange={(e) => setParams(e.target.value ? { brand: e.target.value } : {})}>
            <option value="">Select brand</option>{brands.data?.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </label>
        <label className="text-sm">2. Model
          <select value={model} disabled={!brand || !models.data?.length} onChange={(e) => setParams(e.target.value ? { brand, model: e.target.value } : { brand })}>
            <option value="">{brand && models.data?.length === 0 ? 'No models listed yet' : 'Select model'}</option>{models.data?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
      </div>
      {brands.error && <State error={brands.error} />}
      {brand && models.data?.length === 0 && <div className="card"><p className="mb-3">We have not listed models for this brand yet.</p><Enquire text="I need a replacement display. My phone model is: " /></div>}
      {model && <State loading={displays.loading} error={displays.error} />}
      {model && displays.data?.length === 0 && <div className="card"><p className="mb-3">No display is listed for this model right now.</p><Enquire text="Do you have a display for my phone? Model: " /></div>}
      {model && <div className="grid gap-4 md:grid-cols-3">{displays.data?.map((d) => <DisplayOption key={d.id} d={d} />)}</div>}
    </>
  );
}
