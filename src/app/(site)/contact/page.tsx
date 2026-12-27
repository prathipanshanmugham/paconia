import Link from 'next/link';
import { getBusiness } from '@/lib/settings';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Visit us', description: 'Paconia studio in Perundurai, Erode: address, opening hours, phone and WhatsApp.' };
export default async function Contact() {
  const b = await getBusiness(), map = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${b.address}, ${b.city} ${b.pincode}`)}`;
  return (
    <div className="wrap py-8 lg:py-14">
      <h1 className="text-[2.1rem] sm:text-[2.6rem]">Visit us in Perundurai</h1><p className="mt-2 max-w-xl text-ink-soft">Walk in with your photo or logo on your phone. You can see the materials, check a proof and collect your order here.</p>
      <div className="mt-10 grid gap-10 border-t border-line pt-10 md:grid-cols-2 lg:gap-16">
        <section><h2 className="text-xl">Studio</h2><address className="mt-3 text-lg not-italic">{b.address}<br />{b.city} {b.pincode}<br />{b.state}</address><p className="mt-3 text-ink-soft">{b.hours}</p><a href={map} target="_blank" rel="noreferrer" className="btn-primary btn-lg mt-6">Open in Maps</a></section>
        <section><h2 className="text-xl">Talk to us</h2><p className="mt-3"><a href={`tel:${b.phone.replace(/\s/g, '')}`} className="num text-[1.9rem] font-bold hover:underline">{b.phone}</a></p><p className="mt-1 text-ink-soft">{b.email}</p><div className="mt-6 flex flex-wrap gap-3"><a href={`https://wa.me/${b.whatsapp}`} className="btn-primary btn-lg">WhatsApp us</a><a href={`mailto:${b.email}`} className="btn-secondary btn-lg">Email</a></div><p className="mt-8 text-ink-soft">Asking about an order? <Link href="/track" className="font-semibold text-sky-700 hover:underline">Track it here</Link></p></section>
      </div>
      <p className="mt-12 border-t border-line pt-6 text-sm text-ink-soft">{b.legalName}{b.gstin && `, GSTIN ${b.gstin}`}</p>
    </div>
  );
}
