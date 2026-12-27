import Link from 'next/link';
import { getSession, isStaff } from '@/lib/auth';
import { readCartToken } from '@/lib/cart';
import { db } from '@/lib/db';
import { FAMILIES } from '@/lib/catalog';
import { Logo } from '@/components/ui';
import Menu, { MobileMenu } from '@/components/Menu';

const NAV = 'rounded-lg px-3 py-2 text-[15px] font-semibold text-ink-soft hover:bg-mist hover:text-ink';
export default async function Header() {
  const token = readCartToken(), [s, count] = await Promise.all([getSession(), token ? db.cartLine.count({ where: { cartToken: token } }) : 0]);
  const list = (d: 'brand' | 'gift') => FAMILIES.filter((f) => f.door === d).map((f) => ({ href: `/shop/${f.slug}`, label: f.name }));
  const account = s ? (isStaff(s.role) ? { href: '/desk', label: 'Open the Desk' } : { href: '/account', label: 'My orders' }) : { href: '/signin', label: 'Sign in' };
  return (
    <header className="z-40 border-b border-line bg-white lg:sticky lg:top-0">
      <div className="wrap flex h-[66px] items-center gap-2 lg:h-[78px]">
        <Link href="/" aria-label="Paconia home" className="mr-3 shrink-0 lg:mr-6"><Logo className="h-12 lg:h-[58px]" /></Link>
        <nav className="hidden items-center gap-0.5 lg:flex" aria-label="Main"><Link href="/shop/photo-frames" className={NAV}>Photo frames</Link><Menu label="All products" items={[{ heading: 'Photo frames and gifts' }, ...list('gift'), { divider: true }, { heading: 'For your brand' }, ...list('brand'), { divider: true }, { href: '/shop', label: 'See everything' }]} /><Link href="/quote" className={NAV}>Bulk orders</Link><Link href="/track" className={NAV}>Track an order</Link><Link href="/contact" className={NAV}>Visit us</Link></nav>
        <div className="ml-auto flex items-center gap-1.5"><Link href={account.href} className={`${NAV} hidden sm:block`}>{account.label}</Link>
          <Link href="/cart" className="relative grid h-11 w-11 place-items-center rounded-lg text-ink hover:bg-mist" aria-label={`Cart, ${count} item${count === 1 ? '' : 's'}`}><svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 4h2.2l2.3 11.2h10.4L20.5 8H6.1M9 19.5h.01M17 19.5h.01" /></svg>{count > 0 && <span className="num absolute right-0.5 top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-sky-600 px-1 text-[11px] font-bold text-white">{count}</span>}</Link>
          <div className="lg:hidden"><MobileMenu icon groups={[{ label: 'Photo frames and gifts', items: list('gift') }, { label: 'For your brand', items: list('brand') }, { label: 'Help', items: [{ href: '/quote', label: 'Bulk orders' }, { href: '/track', label: 'Track an order' }, { href: '/artwork-guide', label: 'Preparing your files' }, { href: '/contact', label: 'Visit or contact us' }, account] }]} /></div></div>
      </div>
    </header>
  );
}
