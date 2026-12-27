'use client';
import { useState } from 'react';
import { MAX_PRINT, PHOTO_BLEED, STANDOFF_HOLE, frameLayout, shapePath, standoffs, type FrameConfig, type FrameSize, type FrameSpec, type PhotoCrop } from '@/lib/frames';
import { frameMarks, frameText } from '@/lib/frameArt';
import { fitUps } from '@/lib/pricing';

const save = (b: Blob, name: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); };
const load = (src: string) => new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('A photo could not be loaded')); i.src = src; });
const blobOf = (c: HTMLCanvasElement, type: string, q?: number) => new Promise<Blob>((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error('This browser could not make the file'))), type, q));
/** Writes 300 dpi into the JPEG header so print software opens it at the right size. */
async function withDpi(b: Blob, dpi: number) {
  const a = new Uint8Array(await b.arrayBuffer());
  if (a[2] === 0xff && a[3] === 0xe0) { a[13] = 1; a[14] = dpi >> 8; a[15] = dpi & 255; a[16] = dpi >> 8; a[17] = dpi & 255; }
  return new Blob([a], { type: 'image/jpeg' });
}

/** Ready-to-run files for a photo frame: the print sheet, the cutting outline and the engraving. */
export default function FrameFiles({ cfg, size, spec, qty, name }: { cfg: FrameConfig; size: FrameSize; spec: FrameSpec; qty: number; name: string }) {
  const [busy, setBusy] = useState(''), [err, setErr] = useState('');
  const lay = frameLayout(cfg, size, spec), caps = standoffs(lay, spec), photos = (spec.photos || []).filter(Boolean) as PhotoCrop[];
  const run = (label: string, fn: () => Promise<void>) => async () => { setBusy(label); setErr(''); try { await fn(); } catch (e) { setErr((e as Error).message); } finally { setBusy(''); } };

  const printSheets = run('print', async () => {
    const dpi = 300, mm = dpi / 25.4, W = 320, H = 450, pw = lay.photo.w + 2 * PHOTO_BLEED, ph = lay.photo.h + 2 * PHOTO_BLEED, gap = 2;
    const fit = fitUps(pw, ph, MAX_PRINT.short, MAX_PRINT.long, gap), list = Array.from({ length: qty }, () => photos).flat(), pages = Math.min(12, Math.ceil(list.length / fit.n));
    const imgs = new Map<string, HTMLImageElement>(); for (const p of photos) if (!imgs.has(p.id)) imgs.set(p.id, await load(`/api/files/${p.id}`));
    const cw = fit.rotated ? ph : pw, ch = fit.rotated ? pw : ph, ox = (W - fit.nx * cw - (fit.nx - 1) * gap) / 2, oy = (H - fit.ny * ch - (fit.ny - 1) * gap) / 2;
    for (let pg = 0; pg < pages; pg++) {
      const c = document.createElement('canvas'); c.width = Math.round(W * mm); c.height = Math.round(H * mm);
      const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.scale(mm, mm);
      list.slice(pg * fit.n, (pg + 1) * fit.n).forEach((p, k) => {
        const img = imgs.get(p.id)!, sx = img.naturalWidth, sy = img.naturalHeight, bx = (PHOTO_BLEED / lay.photo.w) * p.w, by = (PHOTO_BLEED / lay.photo.h) * p.h;
        x.save(); x.translate(ox + (k % fit.nx) * (cw + gap) + cw / 2, oy + Math.floor(k / fit.nx) * (ch + gap) + ch / 2); if (fit.rotated) x.rotate(Math.PI / 2);
        x.beginPath(); x.rect(-pw / 2, -ph / 2, pw, ph); x.clip();
        x.drawImage(img, p.x * sx, p.y * sy, p.w * sx, p.h * sy, -pw / 2, -ph / 2, pw, ph); // fills the bleed when the photo ends at the edge
        x.drawImage(img, (p.x - bx) * sx, (p.y - by) * sy, (p.w + 2 * bx) * sx, (p.h + 2 * by) * sy, -pw / 2, -ph / 2, pw, ph);
        x.restore();
        // trim marks
        x.save(); x.translate(ox + (k % fit.nx) * (cw + gap), oy + Math.floor(k / fit.nx) * (ch + gap)); x.strokeStyle = '#000'; x.lineWidth = 0.1;
        for (const [mx, my] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const tx = mx ? cw - PHOTO_BLEED : PHOTO_BLEED, ty = my ? ch - PHOTO_BLEED : PHOTO_BLEED; x.beginPath(); x.moveTo(tx, my ? ch : 0); x.lineTo(tx, my ? ch - 1.6 : 1.6); x.moveTo(mx ? cw : 0, ty); x.lineTo(mx ? cw - 1.6 : 1.6, ty); x.stroke(); }
        x.restore();
      });
      save(await withDpi(await blobOf(c, 'image/jpeg', 0.95), dpi), `${name}-photos${pages > 1 ? `-${pg + 1}` : ''}.jpg`);
      await new Promise((r) => setTimeout(r, 350));
    }
  });
  const cutFile = run('cut', async () => {
    const { w, h } = lay.outer, holes = lay.windows.map((v) => shapePath(spec.window, v.x, v.y, v.w, v.h)), float = cfg.build === 'float';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}" fill="none" stroke-width="0.1"><!-- red: cut the front board. blue: outline of the printed photo. --><g id="cut" stroke="#ff0000"><path d="M2.5 0H${w - 2.5}A2.5 2.5 0 0 1 ${w} 2.5V${h - 2.5}A2.5 2.5 0 0 1 ${w - 2.5} ${h}H2.5A2.5 2.5 0 0 1 0 ${h - 2.5}V2.5A2.5 2.5 0 0 1 2.5 0z"/>${float ? '' : holes.map((d) => `<path d="${d}"/>`).join('')}${caps.map((c) => `<circle cx="${c.x}" cy="${c.y}" r="${STANDOFF_HOLE / 2}"/>`).join('')}</g>${float ? `<g id="photo" stroke="#0000ff">${holes.map((d) => `<path d="${d}"/>`).join('')}</g>` : ''}</svg>`;
    save(new Blob([svg], { type: 'image/svg+xml' }), `${name}-cut.svg`);
  });
  const engraveFile = run('engrave', async () => {
    const k = 500 / 25.4, c = document.createElement('canvas'); c.width = Math.round(lay.outer.w * k); c.height = Math.round(lay.outer.h * k);
    const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.scale(k, k); x.lineCap = 'round'; x.lineJoin = 'round';
    const texts = frameText(lay, spec); for (const t of texts) await document.fonts.load(`${t.weight} 40px ${t.css}`, t.text).catch(() => null);
    for (const m of frameMarks(lay, spec.design, caps)) { const p = new Path2D(m.d); if (m.fill) { x.fillStyle = '#000'; x.fill(p); } else { x.strokeStyle = (m.stroke || 0) < 0 ? '#fff' : '#000'; x.lineWidth = Math.abs(m.stroke || 0.4); x.stroke(p); } }
    x.fillStyle = '#000'; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const t of texts) { x.font = `${t.weight} ${t.size}px ${t.css}`; x.fillText(t.text, t.x, t.y, t.maxW); }
    save(await blobOf(c, 'image/png'), `${name}-engrave.png`);
  });
  const float = cfg.build === 'float', holes = lay.windows, cw = Math.max(...holes.map((v) => v.x + v.w)) - Math.min(...holes.map((v) => v.x)) + 10, ch = Math.max(...holes.map((v) => v.y + v.h)) - Math.min(...holes.map((v) => v.y)) + 10;
  return (
    <div className="no-print mt-3 rounded-xl bg-paper p-3.5 text-sm">
      <p className="num text-ink-soft">Frame {lay.outer.w} × {lay.outer.h} mm. {float ? `Cut two panels: clear front and the chosen back${caps.length ? `, both with four ${STANDOFF_HOLE} mm holes for the wall fixings` : ''}.` : `Cut the front, an MDF back the same size, and a ${Math.round(cw)} × ${Math.round(ch)} mm clear cover.`}</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <button type="button" disabled={!!busy || !photos.length} className="btn-secondary btn-sm" onClick={printSheets}>{busy === 'print' ? 'Making…' : 'Photo print sheet'}</button>
        <button type="button" disabled={!!busy} className="btn-secondary btn-sm" onClick={cutFile}>Laser cutting file</button>
        <button type="button" disabled={!!busy} className="btn-secondary btn-sm" onClick={engraveFile}>{busy === 'engrave' ? 'Making…' : 'Engraving file'}</button>
      </div>
      {!photos.length && <p className="mt-2 text-xs text-amber-800">No photo yet. Add it by changing the order, or ask the customer for it.</p>}
      {err && <p role="alert" className="mt-2 text-xs text-rose-700">{err}</p>}
    </div>
  );
}
