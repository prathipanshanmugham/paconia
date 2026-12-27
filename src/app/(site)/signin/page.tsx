import Link from 'next/link';
import { SignInForm } from '@/components/site/AuthForms';
import { getBusiness } from '@/lib/settings';
export const metadata = { title: 'Sign in' };
export default async function SignIn({ searchParams }: { searchParams: { next?: string } }) {
  const b = await getBusiness(), desk = searchParams.next?.startsWith('/desk');
  return <div className="wrap max-w-md py-10 lg:py-16"><h1 className="text-[2rem]">Sign in</h1><p className="mb-7 mt-1.5 text-ink-soft">{desk ? 'For the Paconia team.' : 'See all your orders and bills in one place. You do not need an account to order.'}</p><SignInForm next={searchParams.next} />{!desk && <p className="mt-6 text-ink-soft">New here? <Link href={`/signup${searchParams.next ? `?next=${encodeURIComponent(searchParams.next)}` : ''}`} className="font-semibold text-sky-700 hover:underline">Create an account</Link></p>}<p className="mt-3 text-sm text-ink-soft">Forgot your password? <a href={`https://wa.me/${b.whatsapp}`} className="font-semibold text-sky-700 hover:underline">WhatsApp us</a> and we will reset it.</p></div>;
}
