/* Procedural surfaces and sample artwork for the 3D mockups, drawn on canvases in the browser (no image downloads). */

export type Surface =
  | 'paper' | 'card' | 'pp' | 'clear' | 'kraft' | 'whitekraft' | 'silver' | 'holo' | 'textured' | 'black'
  | 'acrylic-clear' | 'acrylic' | 'mirror-gold' | 'mirror-silver' | 'mdf' | 'ply' | 'leather';

export const SERIF = '"Lora Variable", "Noto Serif Tamil Variable", Georgia, serif';
/** Canvas text does not wait for web fonts, so load the ones the artwork uses before drawing. */
export async function loadFonts(words: string[] = []) {
  if (typeof document === 'undefined' || !document.fonts) return;
  const say = words.join(' ') || 'Aa', list = ['700 40px "Lora Variable"', '400 40px "Lora Variable"', '600 40px "Figtree Variable"', '400 40px "Great Vibes"'];
  if (/[\u0B80-\u0BFF]/.test(say)) list.push('600 40px "Noto Serif Tamil Variable"');
  await Promise.all(list.map((f) => document.fonts.load(f, say + 'Aa').catch(() => null)));
}

/** Map a material code to the surface we render. */
export function surfaceOf(code = ''): { surface: Surface; base: string } {
  const c = code.toUpperCase();
  if (c.startsWith('PP-CLR')) return { surface: 'clear', base: '#ffffff' };
  if (c.startsWith('KRF') || c.startsWith('PCH-KR')) return { surface: 'kraft', base: '#c49a6c' };
  if (c.startsWith('PCH-WK')) return { surface: 'whitekraft', base: '#f1ede4' };
  if (c.startsWith('PP-SLV') || c.startsWith('MET')) return { surface: 'silver', base: '#c9ced3' };
  if (c.startsWith('PP-HOLO')) return { surface: 'holo', base: '#d8d2f0' };
  if (c.startsWith('PP-WHT')) return { surface: 'pp', base: '#fbfbfb' };
  if (c.startsWith('TEX')) return { surface: 'textured', base: '#f7f4ec' };
  if (c.startsWith('BLK')) return { surface: 'black', base: '#1d1d1f' };
  if (c.startsWith('CRD')) return { surface: 'card', base: '#ffffff' };
  if (c === 'ACR-3-CLR') return { surface: 'acrylic-clear', base: '#ffffff' };
  if (c === 'ACR-3-BLK') return { surface: 'acrylic', base: '#151515' };
  if (c === 'ACR-3-WHT') return { surface: 'acrylic', base: '#f6f6f4' };
  if (c === 'ACR-3-GLD') return { surface: 'mirror-gold', base: '#d4af37' };
  if (c === 'ACR-3-SLV') return { surface: 'mirror-silver', base: '#d9dde2' };
  if (c.startsWith('MDF')) return { surface: 'mdf', base: '#bd9b75' };
  if (c.startsWith('PLY')) return { surface: 'ply', base: '#d8b98c' };
  if (c === 'LTH-BRN') return { surface: 'leather', base: '#6b4126' };
  if (c === 'LTH-BLK') return { surface: 'leather', base: '#232021' };
  if (c.startsWith('LTH')) return { surface: 'leather', base: '#a5683b' };
  return { surface: 'paper', base: '#ffffff' };
}

export function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = Math.max(4, Math.round(w)); c.height = Math.max(4, Math.round(h));
  return c;
}

/* ---- deterministic noise ---- */
function rng(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/** Fill a canvas with a material's base look (fibres, grain, foil…). Used under the artwork and for unprinted parts. */
export function paintSurface(ctx: CanvasRenderingContext2D, w: number, h: number, surface: Surface, base: string, seed = 7) {
  const r = rng(seed);
  if (surface === 'clear' || surface === 'acrylic-clear') { ctx.clearRect(0, 0, w, h); return; }
  ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
  if (surface === 'kraft' || surface === 'whitekraft') {
    for (let i = 0; i < (w * h) / 90; i++) {
      const x = r() * w, y = r() * h, l = 3 + r() * 14, a = r() * Math.PI;
      ctx.strokeStyle = surface === 'kraft' ? `rgba(${90 + r() * 60},${55 + r() * 40},${25 + r() * 25},${0.08 + r() * 0.14})` : `rgba(150,130,100,${0.05 + r() * 0.07})`;
      ctx.lineWidth = 0.6 + r() * 0.8; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
    }
    for (let i = 0; i < (w * h) / 2200; i++) { ctx.fillStyle = `rgba(60,35,15,${0.15 + r() * 0.25})`; ctx.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
  } else if (surface === 'mdf') {
    // pressed fibre board: even tone, tiny light and dark fibres
    for (let i = 0; i < 26; i++) { const x = r() * w, y = r() * h, R = (0.15 + r() * 0.35) * Math.max(w, h), g = ctx.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, r() > 0.5 ? 'rgba(90,55,22,0.045)' : 'rgba(255,236,205,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); }
    for (let i = 0; i < Math.min(26000, (w * h) / 70); i++) { const x = r() * w, y = r() * h, a = r() * Math.PI, l = 2 + r() * 6; ctx.strokeStyle = r() > 0.5 ? `rgba(84,50,20,${0.05 + r() * 0.09})` : `rgba(255,240,214,${0.05 + r() * 0.1})`; ctx.lineWidth = 0.7 + r() * 0.7; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke(); }
  } else if (surface === 'ply') {
    // real wood face: long grain with a few cathedral arcs, running along the longer side
    ctx.save(); const turn = w > h; if (turn) { ctx.translate(w, 0); ctx.rotate(Math.PI / 2); } const W = turn ? h : w, H = turn ? w : h;
    for (let i = 0; i < 12; i++) { const x = r() * W, bw = W * (0.04 + r() * 0.16), g = ctx.createLinearGradient(x - bw, 0, x + bw, 0), dark = r() > 0.45; g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, dark ? 'rgba(146,92,40,0.12)' : 'rgba(255,238,206,0.16)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(x - bw, 0, bw * 2, H); }
    const cx = W * (0.3 + r() * 0.4), ph = r() * 6;
    for (let i = 0; i < 90; i++) {
      const x0 = (i / 90) * W + r() * 5, near = Math.exp(-(((x0 - cx) / (W * 0.2)) ** 2));
      ctx.strokeStyle = `rgba(${120 + r() * 30},${74 + r() * 20},${30 + r() * 14},${0.05 + r() * 0.13})`; ctx.lineWidth = 0.6 + r() * 1.7; ctx.beginPath();
      for (let y = 0; y <= H; y += 14) { const t = y / H; ctx.lineTo(x0 + Math.sin(t * 5 + ph + i * 0.02) * W * 0.012 + near * Math.sign(x0 - cx || 1) * W * 0.09 * (t * t), y); }
      ctx.stroke();
    }
    for (let i = 0; i < Math.min(5000, (W * H) / 260); i++) { ctx.fillStyle = `rgba(92,54,20,${0.08 + r() * 0.16})`; ctx.fillRect(r() * W, r() * H, 0.8 + r() * 0.5, 4 + r() * 14); }
    ctx.restore();
  } else if (surface === 'leather') {
    // mottled hide: soft blotches, a fine grain, burnished edges
    for (let i = 0; i < 46; i++) {
      const x = r() * w, y = r() * h, rad = (0.08 + r() * 0.3) * Math.max(w, h), g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, r() > 0.5 ? 'rgba(40,18,4,0.10)' : 'rgba(255,228,196,0.07)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    for (let i = 0; i < (w * h) / 50; i++) { ctx.fillStyle = r() > 0.5 ? `rgba(0,0,0,${r() * 0.05})` : `rgba(255,255,255,${r() * 0.03})`; ctx.fillRect(r() * w, r() * h, 1 + r() * 1.5, 1 + r() * 1.5); }
    const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.32, w / 2, h / 2, Math.max(w, h) * 0.72);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(30,12,0,0.32)'); ctx.fillStyle = v; ctx.fillRect(0, 0, w, h);
  } else if (surface === 'holo') {
    const g = ctx.createLinearGradient(0, 0, w, h);
    ['#f3d4ff', '#c8f0ff', '#d8ffd8', '#fff4c4', '#ffd2e6', '#d2d8ff'].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c));
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  } else if (surface === 'silver' || surface === 'mirror-silver' || surface === 'mirror-gold') {
    // the room as a mirror finish shows it: light, darker band, light again
    const g = ctx.createLinearGradient(0, 0, w * 0.55, h), gold = surface === 'mirror-gold';
    for (const [t, c] of (gold ? [[0, '#f7e2a0'], [0.28, '#e3b94f'], [0.5, '#c79731'], [0.62, '#f3d785'], [0.8, '#dcae45'], [1, '#c08f2c']] : [[0, '#f4f6f8'], [0.28, '#d3d9de'], [0.5, '#adb6bd'], [0.62, '#eef1f3'], [0.8, '#c8cfd5'], [1, '#aab3ba']]) as [number, string][]) g.addColorStop(t, c);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < h; i += 2) { ctx.fillStyle = `rgba(255,255,255,${r() * 0.05})`; ctx.fillRect(0, i, w, 1); }
  } else if (surface === 'textured') {
    for (let i = 0; i < (w * h) / 40; i++) { ctx.fillStyle = `rgba(120,110,90,${r() * 0.05})`; ctx.fillRect(r() * w, r() * h, 1 + r() * 2, 1); }
  } else {
    for (let i = 0; i < (w * h) / 160; i++) { ctx.fillStyle = `rgba(0,0,0,${r() * 0.018})`; ctx.fillRect(r() * w, r() * h, 1, 1); }
  }
}

/** Grey-scale bump map for a surface (paper tooth, leather pebble, wood grain). */
export function bumpFor(surface: Surface, size = 256, seed = 3) {
  const c = canvas(size, size), ctx = c.getContext('2d')!, r = rng(seed);
  ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, size, size);
  const n = surface === 'leather' ? 2600 : surface === 'kraft' || surface === 'whitekraft' ? 1800 : surface === 'textured' ? 3200 : 700;
  for (let i = 0; i < n; i++) {
    const v = Math.floor(surface === 'leather' ? 112 + r() * 36 : 100 + r() * 60);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    const s = surface === 'leather' ? 0.8 + r() * 1.8 : 0.6 + r() * 1.4;
    ctx.beginPath(); ctx.arc(r() * size, r() * size, s, 0, Math.PI * 2); ctx.fill();
  }
  return c;
}

/* ---- artwork ---- */

export type Design = 'oil' | 'bakery' | 'spice' | 'skincare' | 'thanks' | 'card' | 'wedding' | 'tag' | 'sign' | 'topper' | 'leather' | 'cafe' | 'sticker' | 'sheet';
export const DESIGN_FOR_SHAPE: Record<string, Design> = {
  labels: 'oil', sticker: 'sticker', stickersheet: 'sheet', box: 'skincare', sleeve: 'bakery', tag: 'tag', card: 'thanks', bizcard: 'card',
  invite: 'wedding', pouch: 'spice', acrylic: 'sign', topper: 'topper', leather: 'leather', coaster: 'cafe',
};

const INK = { green: '#2f5d32', deep: '#14303b', terracotta: '#b4532a', gold: '#97701b', plum: '#5b2a4a', teal: '#1d6a73' };

function leaf(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, col: string) {
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = col;
  ctx.beginPath(); ctx.moveTo(0, -s); ctx.bezierCurveTo(s * 0.9, -s * 0.6, s * 0.7, s * 0.6, 0, s); ctx.bezierCurveTo(-s * 0.7, s * 0.6, -s * 0.9, -s * 0.6, 0, -s); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = s * 0.06; ctx.beginPath(); ctx.moveTo(0, -s * 0.8); ctx.lineTo(0, s * 0.9); ctx.stroke(); ctx.restore();
}
function text(ctx: CanvasRenderingContext2D, t: string, x: number, y: number, size: number, col: string, weight = 700, family = SERIF, align: CanvasTextAlign = 'center', spacing = 0) {
  ctx.fillStyle = col; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.font = `${weight} ${size}px ${family}`;
  if ('letterSpacing' in ctx) (ctx as unknown as { letterSpacing: string }).letterSpacing = `${spacing}px`;
  ctx.fillText(t, x, y);
}
const SANS = '"Figtree Variable", "Helvetica Neue", Arial, sans-serif';

/** Draws the printed design for a face. With a logo image, the customer's logo is centred instead of the sample design. */
export function drawArt(ctx: CanvasRenderingContext2D, w: number, h: number, design: Design, surface: Surface, logo?: CanvasImageSource | null, face: 'front' | 'side' | 'back' = 'front') {
  const dark = surface === 'black';
  const ink = dark ? '#f2e7cf' : surface === 'kraft' ? '#2a1d12' : INK.deep;
  const m = Math.min(w, h);
  if (logo) {
    if (face !== 'front') { text(ctx, '', w / 2, h / 2, 10, ink); return; }
    const lw = (logo as HTMLImageElement).width || 1, lh = (logo as HTMLImageElement).height || 1;
    const s = Math.min((w * 0.7) / lw, (h * 0.62) / lh);
    ctx.drawImage(logo, w / 2 - (lw * s) / 2, h / 2 - (lh * s) / 2, lw * s, lh * s);
    return;
  }
  ctx.save();
  switch (design) {
    case 'oil': {
      if (face !== 'front') { text(ctx, 'Cold-pressed in small batches', w / 2, h * 0.3, m * 0.07, ink, 500, SANS); text(ctx, 'Net 1 L. Best before 9 months', w / 2, h * 0.45, m * 0.06, ink, 400, SANS); text(ctx, 'FSSAI 1242 1999 000 123', w / 2, h * 0.6, m * 0.05, ink, 400, SANS); break; }
      ctx.fillStyle = surface === 'kraft' ? 'rgba(255,255,255,0)' : '#f6efd9'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = INK.green; ctx.lineWidth = m * 0.025; ctx.strokeRect(m * 0.05, m * 0.05, w - m * 0.1, h - m * 0.1);
      leaf(ctx, w / 2, h * 0.24, m * 0.11, INK.green);
      text(ctx, 'Malar', w / 2, h * 0.47, m * 0.22, INK.green, 700, SERIF);
      text(ctx, 'GROUNDNUT OIL', w / 2, h * 0.64, m * 0.075, ink, 700, SANS, 'center', m * 0.012);
      text(ctx, 'Wood-pressed in Erode', w / 2, h * 0.76, m * 0.06, ink, 400, SANS);
      break;
    }
    case 'skincare': {
      if (face === 'side') { ctx.fillStyle = '#e9d9c8'; ctx.fillRect(0, 0, w, h * 0.12); text(ctx, 'Vela', w / 2, h * 0.5, m * 0.22, INK.plum, 700); break; }
      if (face === 'back') { text(ctx, 'Rose & vetiver body butter', w / 2, h * 0.3, m * 0.06, ink, 600, SANS); for (let i = 0; i < 5; i++) { ctx.fillStyle = 'rgba(20,48,59,0.25)'; ctx.fillRect(w * 0.18, h * (0.42 + i * 0.07), w * (0.64 - (i % 2) * 0.12), m * 0.012); } break; }
      ctx.fillStyle = '#efe2d3'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = INK.plum; ctx.beginPath(); ctx.arc(w / 2, h * 0.36, m * 0.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#efe2d3'; ctx.beginPath(); ctx.ellipse(w / 2, h * 0.36, m * 0.09, m * 0.15, 0.5, 0, Math.PI * 2); ctx.fill();
      text(ctx, 'Vela', w / 2, h * 0.68, m * 0.2, INK.plum, 700);
      text(ctx, 'BOTANICALS', w / 2, h * 0.8, m * 0.06, INK.plum, 600, SANS, 'center', m * 0.02);
      break;
    }
    case 'bakery': {
      ctx.fillStyle = '#f4d8c2'; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 18; i++) { ctx.fillStyle = i % 2 ? '#e9b994' : '#f4d8c2'; ctx.fillRect((i * w) / 18, 0, w / 36, h); }
      ctx.fillStyle = '#fff8ef'; ctx.beginPath(); ctx.ellipse(w / 2, h / 2, w * 0.18, h * 0.36, 0, 0, Math.PI * 2); ctx.fill();
      text(ctx, 'Nila', w / 2, h * 0.45, m * 0.36, INK.terracotta, 700);
      text(ctx, 'BAKES', w / 2, h * 0.68, m * 0.12, INK.terracotta, 700, SANS, 'center', m * 0.03);
      break;
    }
    case 'spice': {
      if (face !== 'front') { text(ctx, 'Arali', w / 2, h * 0.2, m * 0.1, ink, 700); for (let i = 0; i < 7; i++) { ctx.fillStyle = 'rgba(42,29,18,0.3)'; ctx.fillRect(w * 0.2, h * (0.32 + i * 0.06), w * 0.6, m * 0.01); } break; }
      ctx.fillStyle = INK.terracotta; ctx.beginPath(); ctx.arc(w / 2, h * 0.42, m * 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fbe9d0'; ctx.beginPath(); ctx.arc(w / 2, h * 0.42, m * 0.25, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 8; i++) { ctx.save(); ctx.translate(w / 2, h * 0.42); ctx.rotate((i / 8) * Math.PI * 2); leaf(ctx, 0, -m * 0.16, m * 0.05, INK.green); ctx.restore(); }
      text(ctx, 'Arali', w / 2, h * 0.42, m * 0.14, INK.terracotta, 700);
      text(ctx, 'SAMBAR POWDER', w / 2, h * 0.8, m * 0.075, ink, 800, SANS, 'center', m * 0.01);
      text(ctx, 'Stone-ground, 200 g', w / 2, h * 0.88, m * 0.05, ink, 500, SANS);
      break;
    }
    case 'thanks': {
      ctx.fillStyle = '#fbf4ea'; ctx.fillRect(0, 0, w, h);
      leaf(ctx, w * 0.5, h * 0.18, m * 0.075, INK.green);
      text(ctx, 'Thank you', w / 2, h * 0.46, m * 0.34, INK.green, 400, '"Great Vibes", cursive');
      text(ctx, 'for shopping small', w / 2, h * 0.67, m * 0.085, ink, 600, SANS);
      text(ctx, 'Share a photo and tag @nilabakes', w / 2, h * 0.82, m * 0.06, ink, 500, SANS);
      break;
    }
    case 'card': {
      if (face === 'back') { ctx.fillStyle = INK.teal; ctx.fillRect(0, 0, w, h); leaf(ctx, w / 2, h * 0.42, m * 0.18, '#d9efe8'); text(ctx, 'Arali', w / 2, h * 0.78, m * 0.14, '#ffffff', 700); break; }
      ctx.fillStyle = surface === 'black' ? '#1d1d1f' : '#ffffff'; ctx.fillRect(0, 0, w, h);
      leaf(ctx, w * 0.12, h * 0.25, m * 0.09, INK.teal);
      text(ctx, 'Meena Rajan', w * 0.08, h * 0.5, m * 0.155, surface === 'black' ? '#f5efe2' : INK.deep, 700, SANS, 'left');
      text(ctx, 'Founder, Arali Spices', w * 0.08, h * 0.645, m * 0.09, surface === 'black' ? '#cfc7b6' : INK.teal, 500, SANS, 'left');
      text(ctx, '+91 98765 43210', w * 0.08, h * 0.83, m * 0.085, surface === 'black' ? '#cfc7b6' : ink, 400, SANS, 'left');
      text(ctx, 'arali.in', w * 0.92, h * 0.83, m * 0.085, surface === 'black' ? '#cfc7b6' : ink, 400, SANS, 'right');
      break;
    }
    case 'wedding': {
      ctx.fillStyle = surface === 'black' ? '#1d1d1f' : '#fffaf0'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = INK.gold; ctx.lineWidth = m * 0.008; ctx.strokeRect(m * 0.06, m * 0.06, w - m * 0.12, h - m * 0.12);
      ctx.strokeRect(m * 0.08, m * 0.08, w - m * 0.16, h - m * 0.16);
      text(ctx, 'Together with their families', w / 2, h * 0.2, m * 0.052, INK.gold, 600, SANS);
      text(ctx, 'Priya', w / 2, h * 0.36, m * 0.25, INK.gold, 400, '"Great Vibes", cursive');
      text(ctx, 'and', w / 2, h * 0.48, m * 0.07, INK.gold, 500, SERIF);
      text(ctx, 'Arun', w / 2, h * 0.6, m * 0.25, INK.gold, 400, '"Great Vibes", cursive');
      text(ctx, 'Sunday, 14 February 2027', w / 2, h * 0.78, m * 0.055, surface === 'black' ? '#eadfc8' : ink, 600, SANS);
      text(ctx, 'Erode', w / 2, h * 0.84, m * 0.05, surface === 'black' ? '#eadfc8' : ink, 500, SANS);
      break;
    }
    case 'tag': {
      ctx.fillStyle = surface === 'kraft' ? 'rgba(0,0,0,0)' : '#f3ece1'; ctx.fillRect(0, 0, w, h);
      text(ctx, 'Handmade', w / 2, h * 0.48, m * 0.18, ink, 700, SERIF);
      text(ctx, 'with care in Erode', w / 2, h * 0.6, m * 0.085, ink, 600, SANS);
      leaf(ctx, w / 2, h * 0.8, m * 0.06, INK.green);
      break;
    }
    case 'sticker': {
      ctx.fillStyle = '#f7c948'; ctx.beginPath(); ctx.arc(w / 2, h / 2, m * 0.48, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = INK.terracotta; ctx.beginPath(); ctx.arc(w / 2, h / 2, m * 0.4, 0, Math.PI * 2); ctx.fill();
      text(ctx, 'Nila', w / 2, h * 0.46, m * 0.26, '#fff6e5', 700);
      text(ctx, 'BAKES', w / 2, h * 0.66, m * 0.1, '#fff6e5', 700, SANS, 'center', m * 0.03);
      break;
    }
    case 'sheet': {
      const cols = 3, rows = 4, gx = w / cols, gy = h / rows;
      const cs = ['#b4532a', '#2f5d32', '#1d6a73', '#b8892c', '#5b2a4a', '#f7c948'];
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        const cx = gx * (i + 0.5), cy = gy * (j + 0.5), rr = Math.min(gx, gy) * 0.38, k = (i + j * cols) % cs.length;
        ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, rr + 4, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = cs[k]; ctx.beginPath(); (k % 2 ? ctx.arc(cx, cy, rr, 0, Math.PI * 2) : ctx.roundRect(cx - rr, cy - rr * 0.8, rr * 2, rr * 1.6, rr * 0.3)); ctx.fill();
        text(ctx, ['Nila', 'Arali', 'Vela', 'Malar', 'Hi!', '♥'][k], cx, cy, rr * 0.55, '#ffffff', 700);
      }
      break;
    }
  }
  ctx.restore();
}

/* ---- laser engraving: always one tone, never colour ---- */

export function engraveInk(surface: Surface, base = '#ffffff') {
  const n = parseInt(base.slice(1), 16), light = (0.3 * ((n >> 16) & 255) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255;
  switch (surface) {
    case 'acrylic-clear': return '#809ca8';
    case 'acrylic': return light < 0.4 ? '#e4e8ea' : '#8f999f';
    case 'mirror-gold': return '#fff6dc';
    case 'mirror-silver': return '#5d666d';
    case 'leather': return light < 0.2 ? '#8d7d6f' : '#331a0a';
    default: return '#4d2c12';
  }
}

/** A colour logo as the laser would mark it: dark parts burnt, white left alone. */
function oneTone(logo: HTMLImageElement, ink: string) {
  const s = Math.min(1, 900 / Math.max(logo.width, logo.height)), c = canvas(logo.width * s, logo.height * s), x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(logo, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, c.width, c.height), a = d.data, v = parseInt(ink.slice(1), 16);
  let clear = 0, sum = 0, mass = 0;
  for (let i = 0; i < a.length; i += 4) { const l = (0.3 * a[i] + 0.59 * a[i + 1] + 0.11 * a[i + 2]) / 255; if (a[i + 3] < 40) clear++; sum += l * a[i + 3]; mass += a[i + 3]; }
  const cut = clear > a.length / 4 * 0.03, pale = mass ? sum / mass > 0.8 : false;
  for (let i = 0; i < a.length; i += 4) {
    const l = (0.3 * a[i] + 0.59 * a[i + 1] + 0.11 * a[i + 2]) / 255, t = Math.min(1, Math.max(0, (0.86 - l) / 0.42));
    a[i + 3] = cut && pale ? a[i + 3] : a[i + 3] * (cut ? Math.max(0.25, t) : t);
    a[i] = v >> 16; a[i + 1] = (v >> 8) & 255; a[i + 2] = v & 255;
  }
  x.putImageData(d, 0, 0); return c;
}

export type Words = { text1?: string; text2?: string; font?: string };
/** Text that shrinks to fit the width it has. */
export function fitText(ctx: CanvasRenderingContext2D, t: string, x: number, y: number, size: number, maxW: number, weight: number, css: string) {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `${weight} ${size}px ${css}`;
  const m = ctx.measureText(t).width; if (m > maxW) ctx.font = `${weight} ${(size * maxW) / m}px ${css}`;
  ctx.fillText(t, x, y); return Math.min(m, maxW);
}

/** What the laser marks on signs, tags and coasters: the customer's logo and words, or a sample. */
export function drawEngraving(ctx: CanvasRenderingContext2D, w: number, h: number, design: Design, ink: string, logo?: HTMLImageElement | null, words?: Words, fonts?: { css: string; weight: number }) {
  const m = Math.min(w, h), t1 = words?.text1?.trim(), t2 = words?.text2?.trim(), css = fonts?.css || SERIF, wt = fonts?.weight || 700, safe = design === 'cafe' ? 0.62 : design === 'sign' ? 0.8 : 0.74;
  ctx.save(); ctx.fillStyle = ink; ctx.strokeStyle = ink;
  if (design === 'cafe') { ctx.lineWidth = m * 0.014; ctx.beginPath(); ctx.arc(w / 2, h / 2, m * 0.4, 0, Math.PI * 2); ctx.stroke(); }
  if (logo || t1 || t2) {
    const rows = [logo ? 0.52 : 0, t1 ? (logo ? 0.2 : t2 ? 0.34 : 0.42) : 0, t2 ? 0.14 : 0], gaps = rows.filter(Boolean).length - 1, span = h * (design === 'cafe' ? 0.6 : 0.78), tot = rows.reduce((a, b) => a + b, 0) + gaps * 0.06;
    let y = h / 2 - (tot * span) / 2;
    if (logo) { const c = oneTone(logo, ink), bh = rows[0] * span * (t1 || t2 ? 1 : 1.35), s = Math.min((w * safe) / c.width, bh / c.height); const hh = c.height * s; ctx.drawImage(c, w / 2 - (c.width * s) / 2, (t1 || t2 ? y + bh / 2 : h / 2) - hh / 2, c.width * s, hh); y += bh + 0.06 * span; }
    if (t1) { fitText(ctx, t1, w / 2, y + (rows[1] * span) / 2, rows[1] * span * 0.95, w * safe, wt, css); y += (rows[1] + 0.06) * span; }
    if (t2) fitText(ctx, t2, w / 2, y + (rows[2] * span) / 2, rows[2] * span * 0.95, w * safe, 600, SANS);
    ctx.restore(); return;
  }
  if (design === 'leather') { leaf(ctx, w / 2, h * 0.38, m * 0.13, ink); text(ctx, 'Vela', w / 2, h * 0.68, m * 0.24, ink, 700, css); }
  else if (design === 'cafe') { text(ctx, 'Nila', w / 2, h * 0.46, m * 0.26, ink, 700, css); text(ctx, 'Café, Erode', w / 2, h * 0.63, m * 0.085, ink, 600, SANS); }
  else { text(ctx, 'Arali', w / 2, h * 0.44, Math.min(h * 0.44, w * 0.26), ink, 700, css); text(ctx, 'Spice Works', w / 2, h * 0.74, Math.min(h * 0.15, w * 0.08), ink, 600, SANS); }
  ctx.restore();
}
