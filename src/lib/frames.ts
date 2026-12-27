/**
 * Customised photo frames: options, geometry and photo checks. Pure functions shared by the pricing engine, the
 * website configurator, the 3D preview and the job ticket, so the price, the picture and the cutting size always agree.
 */

export type PhotoCrop = {
  /** Uploaded file, or null while the customer has not added this photo. */
  id: string;
  /** Visible part of the photo, as fractions of its width and height (0–1). */
  x: number; y: number; w: number; h: number;
  /** Size of the original photo in pixels, for the sharpness check. */
  pw: number; ph: number;
};

export type FrameConfig = {
  /** window = board with a cut-out in front of the photo; float = photo between two acrylic panels. */
  build: 'window' | 'float';
  borders: { code: string; label: string; mm: number }[];
  designs: string[];
  windows: string[];
  mounts: string[];
  /** Space between photos in a collage, mm. */
  gap?: number;
};

export type FrameSpec = {
  orient?: 'portrait' | 'landscape';
  border?: string; design?: string; window?: string; mount?: string; font?: string;
  text1?: string; text2?: string;
  photos?: (PhotoCrop | null)[];
};

/** fill = share of the front that the laser engraves. */
export const FRAME_DESIGNS: Record<string, { label: string; fill: number }> = {
  plain: { label: 'Plain, no pattern', fill: 0 },
  wedding: { label: 'Wedding flowers', fill: 0.07 },
  baby: { label: 'Moon and stars', fill: 0.05 },
  family: { label: 'Leaf border', fill: 0.06 },
  festival: { label: 'Kolam corners', fill: 0.06 },
  office: { label: 'Double line', fill: 0.03 },
};
export const FRAME_WINDOWS: Record<string, { label: string }> = {
  rect: { label: 'Rectangle' }, rounded: { label: 'Rounded corners' }, arch: { label: 'Arch top' }, round: { label: 'Oval' }, heart: { label: 'Heart' },
};
export const FRAME_MOUNTS: Record<string, { label: string; material: string }> = {
  stand: { label: 'Stands on a table', material: 'FRM-STAND' },
  wall: { label: 'Hangs on a wall', material: 'FRM-HOOK' },
  standoff: { label: 'Fixed to a wall with metal standoffs', material: 'STANDOFF' },
};
export const FRAME_FONTS: Record<string, { label: string; css: string; weight: number }> = {
  classic: { label: 'Classic', css: '"Lora Variable", "Noto Serif Tamil Variable", Georgia, serif', weight: 600 },
  script: { label: 'Handwritten', css: '"Great Vibes", "Noto Serif Tamil Variable", cursive', weight: 400 },
  modern: { label: 'Modern', css: '"Figtree Variable", "Noto Serif Tamil Variable", sans-serif', weight: 700 },
};
export const MAX_TEXT = 36;

/** Largest board the laser cuts from one 600 × 400 mm sheet. */
export const MAX_BOARD = { long: 590, short: 390 };
/** Largest photo print on an SRA3 sheet, bleed included. */
export const MAX_PRINT = { long: 440, short: 310 };
export const PHOTO_BLEED = 3;

export type FrameSize = { w: number; h: number; n?: number; cols?: number };
export type FrameLayout = {
  outer: { w: number; h: number };
  /** One opening per photo, mm from the top-left corner of the frame. */
  windows: { x: number; y: number; w: number; h: number }[];
  photo: { w: number; h: number };
  n: number;
  border: number;
  text: { x: number; y: number; w: number; h: number; lines: string[] } | null;
};

export const cleanText = (t?: string | null) => (t || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);

export function frameLayout(cfg: FrameConfig, size: FrameSize, f: FrameSpec): FrameLayout {
  const land = f.orient === 'landscape';
  const pw = land ? size.h : size.w, ph = land ? size.w : size.h;
  const n = Math.max(1, size.n || 1);
  const c0 = Math.max(1, size.cols || Math.round(Math.sqrt(n))), r0 = Math.ceil(n / c0);
  const cols = land && n > 1 ? r0 : c0, rows = Math.ceil(n / cols);
  const b = (cfg.borders.find((x) => x.code === f.border) || cfg.borders[0]).mm;
  const gap = cfg.gap ?? 12;
  const lines = [cleanText(f.text1), cleanText(f.text2)].filter(Boolean);
  const bottom = Math.max(b, lines.length === 2 ? 34 : lines.length === 1 ? 26 : 0);
  const w = cols * pw + (cols - 1) * gap + 2 * b, h = rows * ph + (rows - 1) * gap + b + bottom;
  const windows = Array.from({ length: n }, (_, i) => ({ x: b + (i % cols) * (pw + gap), y: b + Math.floor(i / cols) * (ph + gap), w: pw, h: ph }));
  return {
    outer: { w, h }, windows, photo: { w: pw, h: ph }, n, border: b,
    text: lines.length ? { x: b * 0.6, y: h - bottom + 2.5, w: w - b * 1.2, h: bottom - 9.5, lines } : null,
  };
}

/** Metal wall fixings of an acrylic frame: one near each corner, through both panels. r = the visible cap, hole = what the laser cuts. */
export const STANDOFF_HOLE = 7;
export function standoffs(l: FrameLayout, f: Pick<FrameSpec, 'mount'>): { x: number; y: number; r: number }[] {
  if (f.mount !== 'standoff') return [];
  const k = Math.min(l.border / 2, 12), { w, h } = l.outer;
  return [[k, k], [w - k, k], [k, h - k], [w - k, h - k]].map(([x, y]) => ({ x, y, r: 6.5 }));
}

export function frameFits(l: FrameLayout) {
  const long = Math.max(l.outer.w, l.outer.h), short = Math.min(l.outer.w, l.outer.h);
  return long <= MAX_BOARD.long && short <= MAX_BOARD.short;
}

/** Length of the cut around an opening, mm. */
export function windowPerimeter(shape: string | undefined, w: number, h: number) {
  if (shape === 'round') { const a = w / 2, b = h / 2; return Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b))); }
  if (shape === 'heart') return 1.75 * (w + h);
  if (shape === 'arch') return w + 2 * (h - w / 2) + (Math.PI * w) / 2;
  return 2 * (w + h);
}

/* ---- photo quality ---- */

export type Sharpness = { dpi: number; level: 'sharp' | 'ok' | 'soft'; text: string };

/** Print resolution of a cropped photo at its printed size. */
export function sharpness(c: PhotoCrop | null | undefined, photo: { w: number; h: number }): Sharpness | null {
  if (!c || !c.pw || !c.ph) return null;
  const dpi = Math.round(Math.min((c.w * c.pw) / (photo.w / 25.4), (c.h * c.ph) / (photo.h / 25.4)));
  if (dpi >= 200) return { dpi, level: 'sharp', text: 'This photo will print sharp.' };
  if (dpi >= 120) return { dpi, level: 'ok', text: 'This photo will print fine at this size.' };
  return { dpi, level: 'soft', text: 'This photo is small and will look soft at this size. Use a larger photo or a smaller frame.' };
}

/** Largest centred crop of a photo with the given shape, optionally zoomed in and shifted. */
export function cropFor(pw: number, ph: number, aspect: number, zoom = 1, cx = 0.5, cy = 0.5) {
  const src = pw / ph;
  let w = src > aspect ? aspect / src : 1, h = src > aspect ? 1 : src / aspect;
  const z = Math.min(6, Math.max(1, zoom));
  w /= z; h /= z;
  return { x: Math.min(1 - w, Math.max(0, cx - w / 2)), y: Math.min(1 - h, Math.max(0, cy - h / 2)), w, h };
}

/** Keeps the same part of a photo when the opening changes shape. */
export function refit(c: PhotoCrop, aspect: number): PhotoCrop {
  const old = (c.w * c.pw) / (c.h * c.ph);
  if (Math.abs(old - aspect) < 0.002) return c;
  const zoom = cropFor(c.pw, c.ph, old).w / c.w;
  return { ...c, ...cropFor(c.pw, c.ph, aspect, zoom, c.x + c.w / 2, c.y + c.h / 2) };
}
export const zoomOf = (c: PhotoCrop) => cropFor(c.pw, c.ph, (c.w * c.pw) / (c.h * c.ph)).w / c.w;

/** Outline of an opening as an SVG path, in mm. */
export function shapePath(shape: string | undefined, x: number, y: number, w: number, h: number) {
  const n = (v: number) => Math.round(v * 100) / 100, p = (a: number, b: number) => `${n(x + a * w)} ${n(y + b * h)}`;
  if (shape === 'round') return `M${n(x)} ${n(y + h / 2)}a${n(w / 2)} ${n(h / 2)} 0 1 0 ${n(w)} 0a${n(w / 2)} ${n(h / 2)} 0 1 0 ${n(-w)} 0z`;
  if (shape === 'heart') return `M${p(0.5, 1)}C${p(0.42, 0.9)} ${p(0, 0.66)} ${p(0, 0.31)}C${p(0, 0.1)} ${p(0.14, 0)} ${p(0.28, 0)}C${p(0.4, 0)} ${p(0.47, 0.07)} ${p(0.5, 0.15)}C${p(0.53, 0.07)} ${p(0.6, 0)} ${p(0.72, 0)}C${p(0.86, 0)} ${p(1, 0.1)} ${p(1, 0.31)}C${p(1, 0.66)} ${p(0.58, 0.9)} ${p(0.5, 1)}z`;
  if (shape === 'arch') { const r = Math.min(w / 2, h); return `M${n(x)} ${n(y + h)}V${n(y + r)}A${n(w / 2)} ${n(r)} 0 0 1 ${n(x + w)} ${n(y + r)}V${n(y + h)}z`; }
  const r = shape === 'rounded' ? Math.min(w, h) * 0.09 : 0;
  return r ? `M${n(x + r)} ${n(y)}H${n(x + w - r)}A${n(r)} ${n(r)} 0 0 1 ${n(x + w)} ${n(y + r)}V${n(y + h - r)}A${n(r)} ${n(r)} 0 0 1 ${n(x + w - r)} ${n(y + h)}H${n(x + r)}A${n(r)} ${n(r)} 0 0 1 ${n(x)} ${n(y + h - r)}V${n(y + r)}A${n(r)} ${n(r)} 0 0 1 ${n(x + r)} ${n(y)}z` : `M${n(x)} ${n(y)}H${n(x + w)}V${n(y + h)}H${n(x)}z`;
}

export const isTamil = (t: string) => /[\u0B80-\u0BFF]/.test(t);

/** Checks what the customer chose. Returns a plain-language problem, or null. */
export function validateFrame(cfg: FrameConfig, size: FrameSize, f: FrameSpec): string | null {
  if (f.border && !cfg.borders.some((b) => b.code === f.border)) return 'Choose a border width';
  if (f.design && !cfg.designs.includes(f.design)) return 'Choose a pattern';
  if (f.window && !cfg.windows.includes(f.window)) return 'Choose a photo shape';
  if (f.mount && !cfg.mounts.includes(f.mount)) return 'Choose a table stand or wall mount';
  if ((f.text1 || '').length > MAX_TEXT || (f.text2 || '').length > MAX_TEXT) return `Keep each line of text under ${MAX_TEXT} letters`;
  const n = Math.max(1, size.n || 1);
  if ((f.photos?.length || 0) > n) return `This frame holds ${n} photo${n > 1 ? 's' : ''}`;
  for (const p of f.photos || []) {
    if (!p) continue;
    const ok = [p.x, p.y, p.w, p.h].every((v) => Number.isFinite(v) && v >= -0.001 && v <= 1.001) && p.w > 0.02 && p.h > 0.02 && p.x + p.w <= 1.002 && p.y + p.h <= 1.002;
    if (!ok) return 'Position the photo again';
  }
  if (!frameFits(frameLayout(cfg, size, f))) return 'That border is too wide for this photo size. Choose a slimmer border or a smaller photo.';
  return null;
}

/** How many of the frame's photos have been added. */
export const photosAdded = (f: FrameSpec, n: number) => (f.photos || []).slice(0, n).filter(Boolean).length;
