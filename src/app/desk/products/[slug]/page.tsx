import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { requireStaff, seesCost } from '@/lib/auth';
import { getPricing } from '@/lib/settings';
import { toMaterialInfo } from '@/lib/catalog';
import { fileUrl } from '@/lib/files';
import type { ProductConfig } from '@/lib/pricing';
import { Notice, PageHead } from '@/components/ui';
import ActionForm from '@/components/FormMessage';
import SubmitButton from '@/components/SubmitButton';
import ProductEditor from '@/components/desk/ProductEditor';
import { addProductPhotos, makeCoverPhoto, removeProductPhoto } from '@/app/actions/desk-photos';

export default async function ProductPage({ params, searchParams }: { params: { slug: string }; searchParams: { new?: string } }) {
  const s = await requireStaff('catalogue');
  const p = await db.product.findUnique({ where: { slug: params.slug }, include: { photos: { where: { kind: 'PRODUCT' }, orderBy: [{ sort: 'asc' }, { createdAt: 'asc' }] } } });
  if (!p) notFound();
  const [ps, mats] = await Promise.all([getPricing(), db.material.findMany({ where: { active: true }, orderBy: { name: 'asc' } })]);
  return (
    <>
      <PageHead back={{ href: '/desk/products', label: 'Products' }} title={p.name} actions={p.active ? <a href={`/p/${p.slug}`} target="_blank" rel="noreferrer" className="btn-secondary">See it on the website</a> : undefined} />
      {searchParams.new && <div className="mb-5"><Notice tone="good">This is a hidden copy. Change what is different, then set “On the website” to Shown.</Notice></div>}
      <section className="card-pad mb-6"><h2 className="text-lg">Photos</h2><p className="mb-4 mt-1 text-sm text-ink-soft">Real photos of your work sell better than anything else. The first one shows on product cards, beside the live 3D view.</p>
        {p.photos.length > 0 && <ul className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">{p.photos.map((f, i) => <li key={f.id} className="overflow-hidden rounded-xl border border-line">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={fileUrl(f.id)} alt={f.name} className="aspect-square w-full object-cover" /><div className="flex items-center justify-between gap-2 px-2.5 py-2 text-xs">{i > 0 ? <form action={makeCoverPhoto}><input type="hidden" name="id" value={f.id} /><button className="font-semibold text-sky-700 hover:underline">Use first</button></form> : <span className="text-ink-soft">On cards</span>}<form action={removeProductPhoto}><input type="hidden" name="id" value={f.id} /><SubmitButton className="text-rose-700 hover:underline" pendingText="…" confirm="Remove this photo?">Remove</SubmitButton></form></div></li>)}</ul>}
        {p.photos.length < 8 && <ActionForm action={addProductPhotos} resetOnOk><input type="hidden" name="productId" value={p.id} /><div className="flex flex-wrap items-center gap-3"><input type="file" name="photos" multiple accept="image/jpeg,image/png,image/webp" className="input max-w-sm py-2 text-sm" aria-label="Product photos" /><SubmitButton className="btn-secondary" pendingText="Uploading…">Upload photos</SubmitButton></div><p className="hint mt-2">JPG, PNG or WebP, up to 8 MB each. Square photos look best.</p></ActionForm>}</section>
      <ProductEditor key={p.updatedAt.toISOString()} p={{ id: p.id, name: p.name, tagline: p.tagline, description: p.description, family: p.family, hsn: p.hsn, gstRate: p.gstRate, leadDays: p.leadDays, active: p.active, featured: p.featured, model: p.model, config: p.config as unknown as ProductConfig }} ps={ps} mats={mats.map((m) => ({ ...toMaterialInfo(m), ...(seesCost(s.role) ? {} : { cost: undefined }), category: m.category }))} />
    </>
  );
}
