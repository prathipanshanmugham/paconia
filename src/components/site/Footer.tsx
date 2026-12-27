import Link from 'next/link';
import { getBusiness } from '@/lib/settings';
import { FAMILIES } from '@/lib/catalog';
import { Logo } from '@/components/ui';

export default async function Footer() {
  const b = await getBusiness(), col = 'space-y-2.5 text-[15px] text-ink-soft [&_a:hover]:text-ink [&_a:hover]:underline';
  return (
    <footer className="border-t border-line bg-paper">
      <div className="wrap grid grid-cols-2 gap-x-6 gap-y-10 py-12 lg:grid-cols-[1.5fr_1fr_1fr_1.2fr]">
        <div className="col-span-2 lg:col-span-1"><Logo className="h-16" /><p className="mt-4 max-w-xs text-ink-soft">Photo frames, gifts and packaging, made in small runs in Perundurai.</p></div>
        <nav aria-label="Products"><h2 className="mb-3 text-base">Products</h2><ul className={col}>{[...FAMILIES].sort((a, z) => Number(z.key === 'FRAMES') - Number(a.key === 'FRAMES')).map((f) => <li key={f.key}><Link href={`/shop/${f.slug}`}>{f.name}</Link></li>)}</ul></nav>
        <nav aria-label="Help"><h2 className="mb-3 text-base">Help</h2><ul className={col}><li><Link href="/track">Track an order</Link></li><li><Link href="/quote">Bulk orders</Link></li><li><Link href="/artwork-guide">Preparing your files</Link></li><li><Link href="/account">My orders</Link></li><li><Link href="/policies/refunds">Cancellations and refunds</Link></li><li><Link href="/policies/shipping">Delivery and pickup</Link></li></ul></nav>
        <div className="col-span-2 lg:col-span-1"><h2 className="mb-3 text-base">Studio</h2><address className="text-[15px] not-italic text-ink-soft">{b.address}, {b.city} {b.pincode}<br />{b.hours}</address><p className="mt-3"><a href={`tel:${b.phone.replace(/\s/g, '')}`} className="font-semibold hover:underline">{b.phone}</a></p><p className="mt-1"><a href={`https://wa.me/${b.whatsapp}`} className="font-semibold text-sky-700 hover:underline">WhatsApp us</a></p></div>
      </div>
      <div className="border-t border-line"><div className="wrap flex flex-wrap items-center justify-between gap-3 py-5 text-sm text-ink-soft"><span>{b.tradeName} is a brand of {b.legalName}.{b.gstin && ` GSTIN ${b.gstin}`}</span><span className="flex gap-5"><Link href="/policies/terms" className="hover:underline">Terms</Link><Link href="/policies/privacy" className="hover:underline">Privacy</Link></span></div></div>
    </footer>
  );
}
