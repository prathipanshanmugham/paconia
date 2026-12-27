import { STEPS } from '@/lib/flow';

/** Ordered, Artwork, Making, Ready, Delivered. The same line for staff and customers. */
export default function Steps({ at, cancelled = false }: { at: number; cancelled?: boolean }) {
  return (
    <ol className="grid grid-cols-5" aria-label="Progress">
      {STEPS.map((s, i) => {
        const done = !cancelled && i < at, now = !cancelled && i === at;
        return (
          <li key={s} aria-current={now ? 'step' : undefined} className="relative text-center">
            {i > 0 && <span aria-hidden className={`absolute right-1/2 top-3.5 z-0 h-0.5 w-full ${done || now ? 'bg-leaf-300' : 'bg-line'}`} />}
            <span className={`relative z-10 mx-auto grid h-7 w-7 place-items-center rounded-full text-xs font-bold ${done ? 'bg-leaf-300 text-ink' : now ? 'bg-sky-600 text-white ring-4 ring-sky-100' : 'bg-white text-ink-faint ring-2 ring-inset ring-line'}`}>
              {done ? <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 10.5l3.4 3.4L15 6.8" /></svg> : i + 1}
            </span>
            <span className={`mt-1.5 block text-xs sm:text-sm ${now ? 'font-bold text-ink' : done ? 'text-ink' : 'text-ink-faint'}`}>{s}</span>
          </li>
        );
      })}
    </ol>
  );
}
