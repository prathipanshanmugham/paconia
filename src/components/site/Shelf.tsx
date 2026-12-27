/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import Reveal from '@/components/motion/Reveal';

export type OnShelf = { name: string; image: string; href: string; tall: number; ratio: number; price: string | null };

/** Frames standing on a wooden shelf, at their true sizes next to each other. */
export default function Shelf({ items }: { items: OnShelf[] }) {
  return (
    <div className="overflow-x-auto pb-2 [scrollbar-width:none]"><div className="mx-auto w-max min-w-full px-4 sm:px-6 lg:w-full lg:min-w-0 lg:max-w-6xl">
      <ul className="relative z-10 flex items-end justify-between gap-6 px-3 sm:gap-9 lg:gap-6">
        {items.map((it, i) => <Reveal as="li" key={it.name} delay={i * 110} className="shrink-0"><Link href={it.href} className="group block origin-bottom transition-transform duration-300 hover:-translate-y-1.5"><img src={it.image} alt={`${it.name} photo frame`} loading="lazy" decoding="async" style={{ height: `clamp(${Math.round(it.tall * 0.62)}px, ${(it.tall / 11.4).toFixed(1)}vw, ${it.tall}px)`, aspectRatio: String(it.ratio) }} className="block w-auto max-w-none" /></Link></Reveal>)}
      </ul>
      <div aria-hidden className="shelf relative -mt-1.5 h-5 rounded-[3px]" />
      <ul className="flex justify-between gap-6 px-3 pt-5 sm:gap-9 lg:gap-6">{items.map((it) => <li key={it.name} className="shrink-0 text-center" style={{ width: `clamp(${Math.round(it.tall * 0.62 * it.ratio)}px, ${((it.tall * it.ratio) / 11.4).toFixed(1)}vw, ${Math.round(it.tall * it.ratio)}px)` }}><Link href={it.href} className="font-semibold hover:text-sky-700 hover:underline">{it.name}</Link>{it.price && <span className="num block text-sm text-ink-soft">{it.price}</span>}</li>)}</ul>
    </div></div>
  );
}
