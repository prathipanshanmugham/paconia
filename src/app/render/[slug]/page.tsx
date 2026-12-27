import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { fitSpec, startSpec, type ProductConfig, type Spec } from '@/lib/pricing';
import { mockupProps } from '@/lib/mockupProps';
import RenderShot from '@/components/three/RenderShot';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false } };

/** Bare full-screen render of a product, used to make the catalogue pictures (scripts/render_mockups.py). */
export default async function RenderPage({ params, searchParams: q }: { params: { slug: string }; searchParams: Record<string, string | undefined> }) {
  const p = await db.product.findUnique({ where: { slug: params.slug } });
  if (!p) notFound();
  const cfg = p.config as unknown as ProductConfig, pick: Partial<Spec> = {};
  for (const k of ['material', 'finish', 'design', 'window', 'mount', 'border', 'orient', 'font', 'text1', 'text2'] as const) if (q[k]) Object.assign(pick, { [k]: q[k] });
  if (q.extras !== undefined) pick.extras = q.extras.split(',').filter(Boolean);
  if (q.size && cfg.sizes[Number(q.size)]) pick.size = Number(q.size);
  const spec = fitSpec(cfg, { ...startSpec(cfg), ...pick });
  return <RenderShot photos={q.photo ? [`/frames/sample-${Number(q.photo) || 1}.jpg`] : undefined} spec={mockupProps(p, cfg, spec, q.extras === undefined)} view={q.az || q.el ? { azimuth: q.az ? Number(q.az) : undefined, elevation: q.el ? Number(q.el) : undefined } : undefined} />;
}
