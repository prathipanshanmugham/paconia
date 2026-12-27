'use client';
import { useRouter } from 'next/navigation';

const GROUPS: [string, [string, string][]][] = [['Photo frames and gifts', [['photo-frames', 'Photo frames'], ['laser', 'Engraved and laser-cut'], ['cards', 'Cards and invitations']]], ['For your brand', [['labels', 'Labels and stickers'], ['packaging', 'Boxes and packaging'], ['pouches', 'Pouches']]]];
/** Jump between product groups. */
export default function ShopPick({ current }: { current: string }) {
  const router = useRouter();
  return <label className="block w-full text-sm sm:w-64"><span className="label">Show</span><select className="input" value={current} onChange={(e) => router.push(e.target.value ? `/shop/${e.target.value}` : '/shop')}><option value="">All products</option>{GROUPS.map(([g, l]) => <optgroup key={g} label={g}>{l.map(([s, n]) => <option key={s} value={s}>{n}</option>)}</optgroup>)}</select></label>;
}
