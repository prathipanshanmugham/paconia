'use client';
import { FINISH_LABEL, fitSpec, type MaterialInfo, type ProductConfig, type Spec } from '@/lib/pricing';
import { FRAME_DESIGNS, FRAME_FONTS, FRAME_MOUNTS, FRAME_WINDOWS, MAX_TEXT, frameFits, frameLayout } from '@/lib/frames';

export type FieldKey = 'size' | 'orient' | 'material' | 'finish' | 'sides' | 'border' | 'design' | 'window' | 'mount' | 'font' | 'text' | 'extras';
export const LOOK_FIELDS: FieldKey[] = ['size', 'orient', 'material', 'border', 'design', 'window', 'mount', 'finish', 'sides'];

export function materialName(code: string, mats: Record<string, MaterialInfo>) {
  if (mats[code]) return mats[code].name;
  const any = Object.values(mats).find((m) => m.code.startsWith(code + '-'));
  return any ? any.name.replace(/\s*\(.*\)\s*$/, '') : code;
}
export const Sel = ({ label, value, onChange, children, className = '', hint }: { label: string; value: string | number; onChange: (v: string) => void; children: React.ReactNode; className?: string; hint?: string }) => (
  <label className={`block text-sm ${className}`}><span className="label">{label}</span><select className="input" value={value} onChange={(e) => onChange(e.target.value)}>{children}</select>{hint && <span className="hint block">{hint}</span>}</label>
);

/** Every choice of a product as plain dropdowns. The website and the Desk use the same ones, so both always offer the same options. */
export default function SpecFields({ cfg, spec, mats, onChange, show, className = 'grid gap-3 sm:grid-cols-2' }: { cfg: ProductConfig; spec: Spec; mats: Record<string, MaterialInfo>; onChange: (s: Spec) => void; show: FieldKey[]; className?: string }) {
  const set = (p: Partial<Spec>) => onChange(fitSpec(cfg, { ...spec, ...p }));
  const on = (k: FieldKey) => show.includes(k), f = cfg.frame, c = cfg.custom, words = !!f || !!cfg.text;
  const size = spec.size === 'custom' ? null : cfg.sizes[spec.size];
  const dims = (cfg.form === 'flat' ? ['w', 'h'] : ['w', 'd', 'h']) as ('w' | 'h' | 'd')[];
  const range = (k: 'w' | 'h' | 'd') => (c ? { min: k === 'w' ? c.minW : k === 'h' ? c.minH : c.minD ?? 1, max: k === 'w' ? c.maxW : k === 'h' ? c.maxH : c.maxD ?? 999 } : { min: 1, max: 999 });
  const name = (k: string) => (k === 'w' ? (cfg.form === 'flat' ? 'Width' : 'Length') : k === 'h' ? (cfg.form === 'sleeve' ? 'Band height' : 'Height') : 'Depth');
  return (
    <div className={className}>
      {on('size') && (
        <Sel label={f ? 'Photo size' : 'Size'} value={String(spec.size)} onChange={(v) => set(v === 'custom' ? { size: 'custom', w: size?.w || cfg.sizes[0].w, h: size?.h || cfg.sizes[0].h, d: size?.d || cfg.sizes[0].d } : { size: Number(v), w: undefined, h: undefined, d: undefined })}>
          {cfg.sizes.map((s, i) => <option key={i} value={i}>{s.label}</option>)}{c && <option value="custom">My own size</option>}
        </Sel>
      )}
      {on('size') && spec.size === 'custom' && (
        <fieldset className="rounded-xl bg-paper p-3 sm:col-span-2"><legend className="sr-only">Your size in mm</legend>
          <div className={`grid gap-3 ${dims.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
            {dims.map((k) => { const r = range(k); return <label key={k} className="block text-sm"><span className="label">{name(k)}, mm</span><input type="number" inputMode="numeric" className="input" min={r.min} max={r.max} value={spec[k] || ''} onChange={(e) => set({ [k]: Number(e.target.value) })} /><span className="hint block">{r.min} to {r.max}</span></label>; })}
          </div>
        </fieldset>
      )}
      {on('orient') && f && size && size.w !== size.h && <Sel label="Photo direction" value={spec.orient || 'portrait'} onChange={(v) => set({ orient: v as 'portrait' })}><option value="portrait">Upright</option><option value="landscape">Sideways</option></Sel>}
      {on('material') && <Sel label={f ? (f.build === 'float' ? 'Back panel' : 'Wood') : 'Material'} value={spec.material} onChange={(v) => set({ material: v })}>{cfg.materials.map((m) => <option key={m} value={m}>{materialName(m, mats)}</option>)}</Sel>}
      {on('border') && f && size && f.borders.length > 1 && (
        <Sel label="Border width" value={spec.border || f.borders[0].code} onChange={(v) => set({ border: v })}>
          {f.borders.map((b) => { const ok = frameFits(frameLayout(f, size, { ...spec, border: b.code })); return <option key={b.code} value={b.code} disabled={!ok}>{b.label}{ok ? '' : ' (too wide for this size)'}</option>; })}
        </Sel>
      )}
      {on('design') && f && f.designs.length > 1 && <Sel label="Engraved pattern" value={spec.design || f.designs[0]} onChange={(v) => set({ design: v })}>{f.designs.map((d) => <option key={d} value={d}>{FRAME_DESIGNS[d]?.label || d}</option>)}</Sel>}
      {on('window') && f && f.windows.length > 1 && <Sel label="Photo shape" value={spec.window || f.windows[0]} onChange={(v) => set({ window: v })}>{f.windows.map((d) => <option key={d} value={d}>{FRAME_WINDOWS[d]?.label || d}</option>)}</Sel>}
      {on('mount') && f && f.mounts.length > 1 && <Sel label="Table or wall" value={spec.mount || f.mounts[0]} onChange={(v) => set({ mount: v })}>{f.mounts.map((d) => <option key={d} value={d}>{FRAME_MOUNTS[d]?.label || d}</option>)}</Sel>}
      {on('finish') && cfg.finishes.length > 1 && <Sel label={f ? 'Photo finish' : 'Finish'} value={spec.finish} onChange={(v) => set({ finish: v })}>{cfg.finishes.map((x) => <option key={x} value={x}>{f ? (x === 'gloss' ? 'Glossy photo' : 'Matte photo') : FINISH_LABEL[x] || x}</option>)}</Sel>}
      {on('sides') && cfg.sides && <Sel label={cfg.labelStock ? 'Label' : 'Printed sides'} value={spec.sides || 1} onChange={(v) => set({ sides: Number(v) as 1 | 2 })}><option value={1}>{cfg.labelStock ? 'On the front' : 'One side'}</option><option value={2}>{cfg.labelStock ? 'Front and back' : 'Both sides'}</option></Sel>}
      {on('text') && words && <>
        <label className="block text-sm"><span className="label">{f ? 'Name or message' : 'Words to engrave or cut'}</span><input className="input" maxLength={MAX_TEXT} value={spec.text1 || ''} onChange={(e) => set({ text1: e.target.value })} placeholder={f ? 'Arun and Divya' : cfg.font === 'script' ? 'Happy Birthday' : 'Arali Spice Works'} /><span className="hint block">{f ? 'English or Tamil. Leave empty for none.' : 'English or Tamil.'}</span></label>
        <label className="block text-sm"><span className="label">Second line</span><input className="input" maxLength={MAX_TEXT} value={spec.text2 || ''} onChange={(e) => set({ text2: e.target.value })} placeholder={f ? '14 February 2027' : cfg.font === 'script' ? 'Diya' : 'Since 1998'} /></label>
      </>}
      {on('font') && words && (spec.text1 || spec.text2) && <Sel label="Lettering" value={spec.font || cfg.font || 'classic'} onChange={(v) => set({ font: v })}>{Object.entries(FRAME_FONTS).map(([k, x]) => <option key={k} value={k}>{x.label}</option>)}</Sel>}
      {on('extras') && cfg.extras?.map((x) => {
        const has = !!spec.extras?.includes(x.code);
        return <Sel key={x.code} label={x.label} value={has ? 'yes' : 'no'} onChange={(v) => set({ extras: v === 'yes' ? [...(spec.extras || []).filter((e) => e !== x.code), x.code] : (spec.extras || []).filter((e) => e !== x.code) })}><option value="no">No</option><option value="yes">Yes{x.per === 'piece' && x.price ? `, ₹${x.price.toLocaleString('en-IN')} each` : ''}</option></Sel>;
      })}
    </div>
  );
}
