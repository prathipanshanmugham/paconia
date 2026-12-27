import type { ReactNode } from 'react';
import { requireUser } from '@/lib/auth';
import { signOut } from '@/app/actions/auth';
import AccountNav from '@/components/site/AccountNav';

export const metadata = { robots: { index: false } };
export default async function AccountLayout({ children }: { children: ReactNode }) {
  const s = await requireUser('/account');
  return <div className="wrap max-w-5xl py-8 lg:py-12"><div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-line"><div className="flex flex-wrap items-end gap-x-8"><h1 className="pb-4 text-[1.8rem]">{s.name}</h1><AccountNav /></div><form action={signOut}><button className="pb-4 text-sm font-semibold text-ink-soft hover:underline">Sign out</button></form></div>{children}</div>;
}
