import Link from 'next/link';
import { SignUpForm } from '@/components/site/AuthForms';
export const metadata = { title: 'Create an account' };
export default function SignUp({ searchParams }: { searchParams: { next?: string } }) {
  return <div className="wrap max-w-lg py-10 lg:py-16"><h1 className="text-[2rem]">Create an account</h1><p className="mb-7 mt-1.5 text-ink-soft">All your orders, bills and address in one place.</p><SignUpForm next={searchParams.next} /><p className="mt-6 text-ink-soft">Have an account? <Link href={`/signin${searchParams.next ? `?next=${encodeURIComponent(searchParams.next)}` : ''}`} className="font-semibold text-sky-700 hover:underline">Sign in</Link></p></div>;
}
