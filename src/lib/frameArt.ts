/**
 * Draws the engraving on a photo frame as vector paths, in millimetres from the top-left corner. The website preview,
 * the 3D view, the job ticket and the laser file all use this, so they can never disagree.
 */
import { FRAME_FONTS, isTamil, standoffs, type FrameLayout, type FrameSpec } from './frames';

export type Mark = { d: string; fill?: boolean; stroke?: number };
export type TextMark = { text: string; x: number; y: number; size: number; maxW: number; css: string; weight: number };

const n = (v: number) => Math.round(v * 100) / 100;
const rnd = (seed: number) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const at = (x: number, y: number, a: number, l: number) => [x + Math.cos(a) * l, y + Math.sin(a) * l] as const;

function leaf(x: number, y: number, a: number, l: number, w = 0.34): string {
  const [tx, ty] = at(x, y, a, l), [mx, my] = at(x, y, a, l * 0.45), px = Math.cos(a + Math.PI / 2) * l * w, py = Math.sin(a + Math.PI / 2) * l * w;
  return `M${n(x)} ${n(y)}Q${n(mx + px)} ${n(my + py)} ${n(tx)} ${n(ty)}Q${n(mx - px)} ${n(my - py)} ${n(x)} ${n(y)}z`;
}
const dot = (x: number, y: number, r: number) => `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0z`;
function flower(x: number, y: number, r: number, turn = 0): Mark[] {
  const out: Mark[] = [];
  for (let i = 0; i < 5; i++) {
    const a = turn + (i / 5) * Math.PI * 2, [bx, by] = at(x, y, a, r * 0.24), [tx, ty] = at(x, y, a, r);
    const l = at(bx, by, a - 0.62, r * 0.78), q = at(bx, by, a + 0.62, r * 0.78);
    out.push({ d: `M${n(bx)} ${n(by)}C${n(l[0])} ${n(l[1])} ${n(at(tx, ty, a - 1.5, r * 0.3)[0])} ${n(at(tx, ty, a - 1.5, r * 0.3)[1])} ${n(tx)} ${n(ty)}C${n(at(tx, ty, a + 1.5, r * 0.3)[0])} ${n(at(tx, ty, a + 1.5, r * 0.3)[1])} ${n(q[0])} ${n(q[1])} ${n(bx)} ${n(by)}z`, fill: true });
    const v = at(x, y, a, r * 0.72); out.push({ d: `M${n(bx)} ${n(by)}L${n(v[0])} ${n(v[1])}`, stroke: -r * 0.05 });
  }
  out.push({ d: dot(x, y, r * 0.17), fill: true });
  return out;
}
function star(x: number, y: number, r: number, turn = 0): string {
  let d = '';
  for (let i = 0; i < 10; i++) { const [px, py] = at(x, y, turn - Math.PI / 2 + (i / 10) * Math.PI * 2, i % 2 ? r * 0.42 : r); d += `${i ? 'L' : 'M'}${n(px)} ${n(py)}`; }
  return d + 'z';
}
/** A curved sprig: stem with paired leaves, starting at (x, y) and heading along angle a. */
function sprig(x: number, y: number, a: number, len: number, bend: number, size: number): Mark[] {
  const out: Mark[] = [], k = Math.max(3, Math.round(len / (size * 0.95)));
  let px = x, py = y, d = `M${n(x)} ${n(y)}`;
  for (let i = 1; i <= k; i++) {
    const t = i / k, ang = a + bend * t * t, [qx, qy] = at(px, py, ang, len / k), s = size * (1 - 0.45 * t);
    d += `L${n(qx)} ${n(qy)}`;
    if (i < k) { out.push({ d: leaf(qx, qy, ang - 0.85, s), fill: true }, { d: leaf(qx, qy, ang + 0.85, s), fill: true }); } else out.push({ d: leaf(qx, qy, ang, s * 1.1), fill: true });
    px = qx; py = qy;
  }
  out.unshift({ d, stroke: size * 0.09 });
  return out;
}

/** Pattern on the visible border. Keeps clear of the photos, the lettering and the wall fixings. */
export function frameMarks(lay: FrameLayout, design = 'plain', caps: { x: number; y: number; r: number }[] = []): Mark[] {
  const { w: W, h: H } = lay.outer, b = lay.border, out: Mark[] = [], cap = caps[0], past = cap ? cap.x + cap.r + 2.5 : 0;
  const bottom = H - Math.max(...lay.windows.map((w) => w.y + w.h)), mid = b / 2, T = lay.text;
  const inText = (x: number, y: number, r: number) => !!T && x + r > T.x && x - r < T.x + T.w && y + r > T.y - 1;
  if (design === 'office') {
    const r1 = T ? 3 : Math.min(b * 0.24, 7), r2 = r1 + Math.max(1.6, b * 0.055);
    for (const [k, s] of [[r1, 0.7], [r2, 0.35]] as const) out.push({ d: cap ? `M${n(past)} ${n(k)}H${n(W - past)}M${n(W - k)} ${n(past)}V${n(H - past)}M${n(W - past)} ${n(H - k)}H${n(past)}M${n(k)} ${n(H - past)}V${n(past)}` : `M${n(k)} ${n(k)}H${n(W - k)}V${n(H - k)}H${n(k)}z`, stroke: s });
    return out;
  }
  if (design === 'family') {
    // a leafy vine along every side
    const s = Math.min(b * 0.36, 11), run = (x0: number, y0: number, x1: number, y1: number, amp: number) => {
      const len = Math.hypot(x1 - x0, y1 - y0), k = Math.max(4, Math.round(len / (s * 0.8))), a = Math.atan2(y1 - y0, x1 - x0), nx = -Math.sin(a), ny = Math.cos(a);
      let d = '', pen = false;
      for (let i = 0; i <= k * 4; i++) {
        const t = i / (k * 4), o = Math.sin(t * k * Math.PI * 0.5) * amp, x = x0 + (x1 - x0) * t + nx * o, y = y0 + (y1 - y0) * t + ny * o;
        if (inText(x, y, s * 0.4)) { pen = false; continue; }
        d += `${pen ? 'L' : 'M'}${n(x)} ${n(y)}`; pen = true;
        if (i % 4 === 2 && !inText(x, y, s * 0.8)) out.push({ d: leaf(x, y, a + (Math.floor(i / 4) % 2 ? 0.75 : -0.75), s * (0.82 + 0.18 * Math.sin(i))), fill: true });
      }
      out.push({ d, stroke: s * 0.09 });
    };
    const m = mid, c = Math.max(b * 0.72, past);
    run(c, m, W - c, m, b * 0.05); run(W - m, c, W - m, H - (T ? Math.max(bottom + 2, past) : c), b * 0.05); run(m, H - (T ? Math.max(bottom + 2, past) : c), m, c, b * 0.05); if (!T) run(W - c, H - bottom / 2, c, H - bottom / 2, b * 0.05);
    for (const [x, y] of [[m, m], [W - m, m], [m, H - bottom / 2], [W - m, H - bottom / 2]] as const) if (!cap && !inText(x, y, s * 0.6)) out.push(...flower(x, y, s * 0.62, 0.3));
    return out;
  }
  if (design === 'wedding') {
    const R = Math.min(b * 0.34, 13), corner = (x: number, y: number, dx: 1 | -1, dy: 1 | -1, big: number) => {
      const hx = dx > 0 ? 0 : Math.PI, vy = dy > 0 ? Math.PI / 2 : -Math.PI / 2, r = R * big;
      if (cap) { // the metal cap takes the place of the big flower
        const q = past - Math.min(x, W - x), e = r * 0.62; out.push(...flower(x + dx * (q + e), y, e, 0.9), ...flower(x, y + dy * (q + e), e, 0.4), ...sprig(x + dx * (q + 2.1 * e), y, hx, Math.min(W * 0.2, r * 4), -dx * dy * 0.12, r * 0.66), ...sprig(x, y + dy * (q + 2.1 * e), vy, Math.min(H * 0.18, r * 4), dx * dy * 0.12, r * 0.66));
        return;
      }
      out.push(...sprig(x + dx * r * 1.95, y + dy * r * 0.22, hx + (dx * dy > 0 ? 0.03 : -0.03), Math.min(W * 0.24, r * 4.8), -dx * dy * 0.16, r * 0.72));
      out.push(...sprig(x + dx * r * 0.22, y + dy * r * 1.95, vy - (dx * dy > 0 ? 0.03 : -0.03), Math.min(H * 0.2, r * 4.8), dx * dy * 0.16, r * 0.72));
      out.push(...flower(x, y, r, 0.2 * dx), ...flower(x + dx * r * 1.55, y + dy * r * 0.3, r * 0.52, 0.9), ...flower(x + dx * r * 0.3, y + dy * r * 1.55, r * 0.52, 0.4));
    };
    const m = cap ? cap.x : Math.max(R * 1.05, mid);
    corner(m, m, 1, 1, 1); corner(W - m, m, -1, 1, 1);
    if (!T) { corner(m, H - m, 1, -1, 1); corner(W - m, H - m, -1, -1, 1); }
    else for (const [x, dx] of [[mid, 1], [W - mid, -1]] as const) { const y = H - Math.max(bottom, past) - R * 0.4; out.push(...flower(x, y, R * 0.8, 0.5), ...sprig(x, y - R * 0.7, -Math.PI / 2 - 0.03 * dx, Math.min(H * 0.18, R * 4), 0.1 * dx, R * 0.6)); }
    return out;
  }
  if (design === 'baby') {
    const r = rnd(Math.round(W * 7 + H)), m = mid, R = Math.min(b * 0.36, 12), mx = cap ? past + R * 1.05 : m;
    out.push({ d: `M${n(mx + R * 0.45)} ${n(m - R * 0.95)}A${n(R)} ${n(R)} 0 1 0 ${n(mx + R * 0.95)} ${n(m + R * 0.45)}A${n(R * 0.8)} ${n(R * 0.8)} 0 0 1 ${n(mx + R * 0.45)} ${n(m - R * 0.95)}z`, fill: true });
    const place = (x: number, y: number) => { const s = b * (0.07 + r() * 0.12); if (Math.hypot(x - mx, y - m) < R * 1.9 || inText(x, y, s) || caps.some((c) => Math.hypot(x - c.x, y - c.y) < c.r + s + 2)) return; out.push(r() > 0.35 ? { d: star(x, y, s, r() * 1.2), fill: true } : { d: dot(x, y, s * 0.35), fill: true }); };
    const step = b * 0.42, jit = () => (r() - 0.5) * b * 0.5;
    for (let x = m; x < W - b * 0.3; x += step) { place(x, m + jit()); if (!T) place(x, H - bottom / 2 + jit()); }
    for (let y = b; y < H - (T ? bottom : b * 0.6); y += step) { place(m + jit(), y); place(W - m + jit(), y); }
    if (T) for (const x of [m * 0.7, W - m * 0.7]) place(x, H - bottom * 0.45);
    return out;
  }
  if (design === 'festival') {
    // kolam: looped petals around a grid of dots, at the corners, with a dotted line between
    const R = Math.min(b * 0.4, 15), kolam = (x: number, y: number, r: number) => {
      const lw = r * 0.085;
      for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2, t = at(x, y, a, r * 1.02), l = at(x, y, a - 0.62, r * 0.92), q = at(x, y, a + 0.62, r * 0.92); out.push({ d: `M${n(x)} ${n(y)}Q${n(l[0])} ${n(l[1])} ${n(t[0])} ${n(t[1])}Q${n(q[0])} ${n(q[1])} ${n(x)} ${n(y)}`, stroke: lw }, { d: dot(...at(x, y, a, r * 0.62), r * 0.075), fill: true }); }
      for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2, c = at(x, y, a, r * 0.72), s = r * 0.27; out.push({ d: `M${n(c[0] - s)} ${n(c[1])}a${n(s)} ${n(s)} 0 1 0 ${n(2 * s)} 0a${n(s)} ${n(s)} 0 1 0 ${n(-2 * s)} 0z`, stroke: lw }, { d: dot(c[0], c[1], r * 0.075), fill: true }); }
      out.push({ d: dot(x, y, r * 0.09), fill: true });
    };
    const m = Math.max(R * 1.05, mid), yb = H - m;
    if (!cap) { kolam(m, m, R); kolam(W - m, m, R); kolam(m, yb, R); kolam(W - m, yb, R); }
    const line = (x0: number, y0: number, x1: number, y1: number) => { const len = Math.hypot(x1 - x0, y1 - y0), k = Math.max(2, Math.round(len / (b * 0.24))); for (let i = 0; i <= k; i++) { const x = x0 + ((x1 - x0) * i) / k, y = y0 + ((y1 - y0) * i) / k; if (!inText(x, y, 1)) out.push(i % 3 === 1 ? { d: `M${n(x - b * 0.07)} ${n(y)}L${n(x)} ${n(y - b * 0.07)}L${n(x + b * 0.07)} ${n(y)}L${n(x)} ${n(y + b * 0.07)}z`, stroke: b * 0.022 } : { d: dot(x, y, b * 0.026), fill: true }); } };
    const e = cap ? past + 1 : m + R * 1.5, yl = cap ? H - past - 1 : yb - R * 1.5; line(e, mid, W - e, mid); line(mid, e, mid, yl); line(W - mid, e, W - mid, yl); if (cap) { const c = b * 0.42; kolam(W / 2, mid, c); } if (!T) line(e, H - bottom / 2, W - e, H - bottom / 2);
    return out;
  }
  return out;
}

/** Engraved lines of text, sized to fit their strip. */
export function frameText(lay: FrameLayout, spec: FrameSpec): TextMark[] {
  const T = lay.text;
  if (!T) return [];
  const font = FRAME_FONTS[spec.font || 'classic'] || FRAME_FONTS.classic, two = T.lines.length === 2;
  const width = (t: string, size: number) => {
    const per = isTamil(t) ? 0.86 : spec.font === 'script' ? 0.44 : spec.font === 'modern' ? 0.56 : 0.53;
    return [...t.normalize('NFC')].filter((c) => !/[\u0BBE-\u0BCD\u0BD7]/.test(c) || !isTamil(t)).length * per * size + (isTamil(t) ? 0.25 * size : 0);
  };
  return T.lines.map((text, i) => {
    // corner motifs keep their space beside the lettering
    const { w: W } = lay.outer, c = standoffs(lay, spec)[0], side = c ? c.x + c.r + 3 : spec.design === 'festival' ? Math.max(Math.min(lay.border * 0.4, 15) * 1.05, lay.border / 2) + Math.min(lay.border * 0.4, 15) * 1.25 : spec.design === 'wedding' ? lay.border * 0.95 : 0;
    const maxW = Math.min(T.w, W - 2 * side) * 0.98, h = two ? (i ? T.h * 0.36 : T.h * 0.6) : T.h * 0.78, big = spec.font === 'script' ? 1.12 : 0.92, size = Math.min(h * big, maxW / Math.max(1, width(text, 1)));
    return { text, x: T.x + T.w / 2, y: T.y + (two ? (i ? T.h * 0.84 : T.h * 0.32) : T.h * 0.5), size, maxW, css: font.css, weight: font.weight };
  });
}

/** Colours of the front panel and of the engraving on it. */
export const FRAME_LOOK: Record<string, { front: string; edge: string; ink: string }> = {
  'MDF-3': { front: '#bd9b75', edge: '#8a6236', ink: '#4a2a12' }, 'PLY-3': { front: '#e3c79c', edge: '#a9814c', ink: '#5b3414' },
  'ACR-3-CLR': { front: '#eaf4f7', edge: '#b9d6de', ink: '#8fa9b3' }, 'ACR-3-BLK': { front: '#1b1b1d', edge: '#000000', ink: '#dfe3e6' }, 'ACR-3-WHT': { front: '#f7f7f5', edge: '#d9dcdc', ink: '#9aa3a8' },
  'ACR-3-GLD': { front: '#d9b250', edge: '#a07c22', ink: '#fff6dc' }, 'ACR-3-SLV': { front: '#c9cfd5', edge: '#9aa1a8', ink: '#5d666d' },
};
