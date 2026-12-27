import { TrackForm } from '@/components/site/PublicForms';
export const metadata = { title: 'Track an order' };
export default function Track() {
  return <div className="wrap max-w-3xl py-8 lg:py-14"><h1 className="text-[2.1rem] sm:text-[2.6rem]">Track an order</h1><p className="mb-8 mt-2 text-ink-soft">Enter the order number and the mobile number you ordered with.</p><TrackForm /></div>;
}
