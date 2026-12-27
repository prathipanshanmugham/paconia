'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
export default function AccountNav() {
  const path = usePathname();
  return <nav className="flex gap-6" aria-label="My account">{[['/account', 'Orders'], ['/account/profile', 'My details']].map(([h, l]) => <Link key={h} href={h} aria-current={path === h ? 'page' : undefined} className={`-mb-px border-b-2 pb-4 font-semibold ${path === h ? 'border-sky-600' : 'border-transparent text-ink-soft hover:text-ink'}`}>{l}</Link>)}</nav>;
}
