import type { Model, ProductConfig, Spec } from './pricing';
import type { MockupSpec } from '@/components/three/mockup';

/** What the 3D view needs to show a product exactly as it was chosen. */
export function mockupProps(p: { shape: string; model: Model }, cfg: ProductConfig, spec: Spec, /** true = show it with its usual fittings, whatever was chosen. */ dressed = false): Omit<MockupSpec, 'logo' | 'photos'> {
  const s = spec.size === 'custom' ? null : cfg.sizes[spec.size] || cfg.sizes[0], first = cfg.sizes[0];
  return {
    shape: p.shape, w: s?.w ?? (spec.w || first.w), h: s?.h ?? (spec.h || first.h), d: s?.d ?? spec.d, round: s?.round, hex: s?.hex, lw: s?.lw, lh: s?.lh,
    extras: dressed ? undefined : spec.extras || [],
    material: p.model === 'POUCH' && s?.code ? `${spec.material}-${s.code}` : spec.material, finish: spec.finish,
    words: cfg.text ? { text1: spec.text1, text2: spec.text2, font: spec.font || cfg.font } : undefined,
    frame: cfg.frame && s ? { cfg: cfg.frame, size: s, spec } : undefined,
  };
}
