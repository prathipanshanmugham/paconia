'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Icon from './Icon';

export type NavItem = { href: string; label: string; icon: string; count?: number; exact?: boolean };

const Search = ({ autoFocus = false }: { autoFocus?: boolean }) => (
  <form action="/desk/search" role="search" className="relative w-full">
    <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
    <input name="q" type="search" autoFocus={autoFocus} className="input py-2 pl-9" placeholder="Find an order, customer, quote or product" aria-label="Search the Desk" />
  </form>
);

/** The Desk frame: menu on the left (a bottom bar on phones), search and "New" at the top. */
export default function Shell({ nav, create, user, logo, signOut, children }: { nav: NavItem[]; create: { href: string; label: string }[]; user: { name: string; role: string }; logo: ReactNode; signOut: ReactNode; children: ReactNode }) {
  const path = usePathname(), [menu, setMenu] = useState<'new' | 'more' | null>(null), newRef = useRef<HTMLDivElement>(null);
  useEffect(() => setMenu(null), [path]);
  useEffect(() => {
    if (!menu) return;
    const off = (e: MouseEvent | KeyboardEvent) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : menu === 'new' && !newRef.current?.contains(e.target as Node) && !(e.target as HTMLElement).closest('[data-sheet]')) setMenu(null); };
    document.addEventListener('mousedown', off); document.addEventListener('keydown', off);
    return () => { document.removeEventListener('mousedown', off); document.removeEventListener('keydown', off); };
  }, [menu]);
  const on = (n: NavItem) => (n.exact ? path === n.href : path === n.href || path.startsWith(n.href + '/'));
  const tabs = [nav.find((n) => n.href === '/desk'), nav.find((n) => n.href === '/desk/orders'), nav.find((n) => n.href === '/desk/production')].filter(Boolean) as NavItem[];
  const Count = ({ n }: { n?: number }) => (n ? <span className="num ml-auto rounded-full bg-sky-600 px-2 py-0.5 text-xs font-bold leading-4 text-white">{n > 99 ? '99+' : n}</span> : null);
  const row = (n: NavItem) => (
    <Link key={n.href} href={n.href} aria-current={on(n) ? 'page' : undefined} className={`flex items-center gap-3 rounded-lg px-3 py-2 text-[15px] font-medium transition-colors ${on(n) ? 'bg-sky-50 font-semibold text-sky-700' : 'text-ink-soft hover:bg-paper hover:text-ink'}`}><Icon name={n.icon} />{n.label}<Count n={n.count} /></Link>
  );
  const createList = <ul data-sheet>{create.map((c) => <li key={c.href}><Link href={c.href} className="block rounded-lg px-3 py-2.5 text-[15px] font-medium hover:bg-sky-50">{c.label}</Link></li>)}</ul>;
  return (
    <div className="min-h-screen bg-paper lg:pl-[232px]">
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-[232px] flex-col border-r border-line bg-white lg:flex">
        <Link href="/desk" className="flex items-center gap-2.5 px-5 pb-3 pt-5" aria-label="Paconia Desk home">{logo}<span className="font-bold">Desk</span></Link>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2" aria-label="Desk">{nav.map(row)}</nav>
        <div className="border-t border-line p-4 text-sm"><p className="font-semibold">{user.name}</p><p className="text-xs text-ink-faint">{user.role}</p><div className="mt-2 flex items-center justify-between"><Link href="/" className="text-xs font-semibold text-sky-700 hover:underline">See the website</Link>{signOut}</div></div>
      </aside>

      <header className="no-print sticky top-0 z-20 border-b border-line bg-white/95 backdrop-blur">
        <div className="flex items-center gap-3 px-4 py-2.5 sm:px-6">
          <Link href="/desk" className="lg:hidden" aria-label="Paconia Desk home">{logo}</Link>
          <div className="max-w-xl flex-1"><Search /></div>
          {create.length > 0 && (
            <div ref={newRef} className="relative ml-auto hidden sm:block">
              <button type="button" className="btn-primary" aria-expanded={menu === 'new'} onClick={() => setMenu(menu === 'new' ? null : 'new')}><Icon name="plus" className="h-4 w-4" />New</button>
              {menu === 'new' && <div className="absolute right-0 top-full z-50 mt-2 w-52 rounded-xl bg-white p-1.5 shadow-menu">{createList}</div>}
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-[1240px] px-4 pb-28 pt-6 sm:px-6 lg:pb-12 lg:pt-8">{children}</main>

      <nav className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Desk, quick bar">
        {tabs.slice(0, 2).map((n) => <Tab key={n.href} n={n} on={on(n)} />)}
        <button type="button" onClick={() => setMenu(menu === 'new' ? null : 'new')} aria-expanded={menu === 'new'} className="flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold text-sky-700"><span className="grid h-7 w-7 place-items-center rounded-full bg-sky-600 text-white"><Icon name="plus" className="h-4 w-4" /></span>New</button>
        {tabs[2] ? <Tab n={tabs[2]} on={on(tabs[2])} /> : <span />}
        <button type="button" onClick={() => setMenu(menu === 'more' ? null : 'more')} aria-expanded={menu === 'more'} className="flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold text-ink-soft"><span className="grid h-7 w-7 place-items-center"><Icon name="menu" className="h-5 w-5" /></span>More</button>
      </nav>
      {menu && (
        <div className={`fixed inset-0 z-40 bg-ink/40 ${menu === 'new' ? 'sm:hidden' : ''} lg:hidden`} onClick={() => setMenu(null)}>
          <div data-sheet role="dialog" aria-label={menu === 'new' ? 'New' : 'Menu'} className="absolute inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto rounded-t-2xl bg-white p-4 pb-24" onClick={(e) => e.stopPropagation()}>
            {menu === 'new' ? createList : <><div className="space-y-0.5">{nav.map(row)}</div><div className="mt-4 flex items-center justify-between border-t border-line pt-4 text-sm"><div><p className="font-semibold">{user.name}</p><p className="text-xs text-ink-faint">{user.role}</p></div>{signOut}</div></>}
          </div>
        </div>
      )}
    </div>
  );
}
const Tab = ({ n, on }: { n: NavItem; on: boolean }) => (
  <Link href={n.href} aria-current={on ? 'page' : undefined} className={`relative flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${on ? 'text-sky-700' : 'text-ink-soft'}`}><span className="relative grid h-7 w-7 place-items-center"><Icon name={n.icon} className="h-5 w-5" />{!!n.count && <span className="num absolute -right-2.5 -top-1 rounded-full bg-sky-600 px-1.5 text-[10px] font-bold leading-4 text-white">{n.count}</span>}</span>{n.label}</Link>
);
