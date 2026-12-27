import Link from 'next/link';
import { db } from '@/lib/db';
import { requireStaff } from '@/lib/auth';
import { FAMILIES } from '@/lib/catalog';
import { productCards } from '@/lib/shop';
import { inr2 } from '@/lib/format';
import { Badge, PageHead, Tabs } from '@/components/ui';
import ActionForm from '@/components/FormMessage';
import SubmitButton from '@/components/SubmitButton';
import { Fold } from '@/components/desk/OrderForms';
import { copyProduct } from '@/app/actions/desk-admin';

export const metadata = { title: 'Products' };
const TABS = [{ href: '/desk/products', label: 'Products' }, { href: '/desk/products/rates', label: 'Rates and costs' }, { href: '/desk/tools', label: 'Calculators' }];

export default async function Products() {
  await requireStaff('catalogue');
  const [cards, all] = await Promise.all([productCards({ hidden: true }), db.product.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } })]);
  return (
    <>
      <PageHead title="Products" sub="What you sell, with its sizes, materials and prices. Changes show on the website at once." />
      <Tabs current="/desk/products" items={TABS} />
      <div className="mb-6 max-w-2xl"><Fold title="Add a product"><ActionForm action={copyProduct} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]"><label className="block text-sm"><span className="label">Name</span><input name="name" required className="input" placeholder="Wedding return gift box" /></label><label className="block text-sm"><span className="label">Start from something similar</span><select name="from" className="input">{all.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><SubmitButton>Create</SubmitButton></ActionForm><p className="hint mt-3">It stays hidden until you have changed it and set it to “Shown”.</p></Fold></div>
      <div className="space-y-8">{FAMILIES.map((f) => { const list = cards.filter((c) => c.family === f.key); return list.length ? (
        <section key={f.key}><h2 className="mb-3 text-lg">{f.name}</h2><ul className="card divide-y divide-line overflow-hidden">{list.map((p) => <li key={p.id}><Link href={`/desk/products/${p.slug}`} className="flex items-center gap-4 px-4 py-3 hover:bg-sky-50/60">{p.image ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={p.image.src} alt="" className="bg-studio h-14 w-14 shrink-0 rounded-lg object-cover" /> : <span className="h-14 w-14 shrink-0 rounded-lg bg-mist" />}<span className="min-w-0 flex-1"><span className="block truncate font-semibold">{p.name}</span><span className="num block truncate text-sm text-ink-soft">{p.fromUnit ? `From ${inr2(p.fromUnit)} each` : 'No price yet'}, GST {p.gstRate}%, ready in {p.leadDays} days</span></span>{p.featured && p.active && <span className="hidden sm:block"><Badge tone="info">On the home page</Badge></span>}<Badge tone={p.active ? 'good' : 'muted'}>{p.active ? 'Shown' : 'Hidden'}</Badge></Link></li>)}</ul></section>) : null; })}</div>
    </>
  );
}
