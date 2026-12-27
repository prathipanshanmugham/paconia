import Link from 'next/link';
import { notFound } from 'next/navigation';
import { POLICIES } from '@/lib/policies';
import { getBusiness } from '@/lib/settings';

export const dynamic = 'force-dynamic';
export function generateMetadata({ params }: { params: { slug: string } }) { return { title: POLICIES[params.slug]?.title || 'Policy' }; }

export default async function Policy({ params }: { params: { slug: string } }) {
  const p = POLICIES[params.slug];
  if (!p) notFound();
  const b = await getBusiness();
  return (
    <div className="wrap max-w-3xl py-8 lg:py-14">
      <h1 className="text-[2.1rem] sm:text-[2.6rem]">{p.title}</h1>
      <div className="mt-8 space-y-7">{p.body(b).map(([h, t]) => <section key={h}><h2 className="text-lg">{h}</h2><p className="mt-1 text-ink-soft">{t}</p></section>)}</div>
      <nav aria-label="Other policies" className="mt-12 flex flex-wrap gap-x-7 gap-y-2 border-t border-line pt-6">{Object.entries(POLICIES).filter(([k]) => k !== params.slug).map(([k, v]) => <Link key={k} href={`/policies/${k}`} className="font-semibold text-sky-700 hover:underline">{v.title}</Link>)}</nav>
    </div>
  );
}
