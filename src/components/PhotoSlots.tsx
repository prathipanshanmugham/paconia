'use client';
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from 'react';
import { cropFor, frameLayout, shapePath, sharpness, zoomOf, type FrameConfig, type FrameSize, type FrameSpec, type PhotoCrop } from '@/lib/frames';

export type PhotoUrls = Record<string, string>;

/** Reads a photo's real size, the way it will be shown (phone rotation applied). */
const measure = (url: string) => new Promise<{ w: number; h: number }>((ok, bad) => { const i = new Image(); i.onload = () => ok({ w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => bad(new Error('unreadable')); i.src = url; });

/** Checks photos, measures them and stores them. Used wherever a customer adds a photo. */
export async function sendPhotos(files: File[], uploadUrl = '/api/upload') {
  const ready: { file: File; url: string; w: number; h: number }[] = [];
  for (const file of files) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error(`${file.name}: please use a JPG or PNG photo`);
    if (file.size > 40 * 1024 * 1024) throw new Error(`${file.name}: photos must be under 40 MB`);
    const url = URL.createObjectURL(file), m = await measure(url).catch(() => { throw new Error(`${file.name} could not be opened. Please try another photo.`); });
    ready.push({ file, url, ...m });
  }
  const fd = new FormData(); ready.forEach((r) => fd.append('files', r.file));
  const res = await fetch(uploadUrl, { method: 'POST', body: fd }), data = await res.json().catch(() => ({ error: 'The upload did not finish. Check your connection and try again.' }));
  if (!res.ok) throw new Error(data.error || 'The upload did not finish. Please try again.');
  return ready.map((r, k) => ({ id: data.files[k]?.id as string | undefined, url: r.url, w: r.w, h: r.h })).filter((x): x is { id: string; url: string; w: number; h: number } => !!x.id);
}

/** Add photos, then drag and zoom each one inside its opening. */
export default function PhotoSlots({ cfg, size, spec, urls, onUrls, onPhotos, uploadUrl = '/api/upload' }: {
  cfg: FrameConfig; size: FrameSize; spec: FrameSpec; urls: PhotoUrls; onUrls: (u: PhotoUrls) => void; onPhotos: (p: (PhotoCrop | null)[]) => void; uploadUrl?: string;
}) {
  const lay = frameLayout(cfg, size, spec), n = lay.n, aspect = lay.photo.w / lay.photo.h;
  const photos = Array.from({ length: n }, (_, i) => spec.photos?.[i] || null), added = photos.filter(Boolean).length;
  const [open, setOpen] = useState(0), [busy, setBusy] = useState(''), [err, setErr] = useState('');
  const pick = useRef<HTMLInputElement>(null), target = useRef<number | null>(null), latest = useRef(urls);
  latest.current = urls;
  useEffect(() => { if (open >= n) setOpen(0); }, [n, open]);

  async function add(list: File[]) {
    const files = list.slice(0, target.current === null ? n : 1);
    if (!files.length) return;
    setErr(''); setBusy(files.length > 1 ? `Adding ${files.length} photos…` : 'Adding your photo…');
    try {
      const ready = await sendPhotos(files, uploadUrl);
      const next = [...photos], u = { ...latest.current }; let first = -1;
      ready.forEach((r, k) => {
        let slot = target.current !== null ? target.current : next.findIndex((x) => !x);
        if (slot < 0) slot = k % n;
        next[slot] = { id: r.id, ...cropFor(r.w, r.h, aspect), pw: r.w, ph: r.h }; u[r.id] = r.url; if (first < 0) first = slot;
      });
      onUrls(u); onPhotos(next); if (first >= 0) setOpen(first);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(''); target.current = null; if (pick.current) pick.current.value = ''; }
  }
  const choose = (slot: number | null) => { target.current = slot; if (pick.current) { pick.current.multiple = slot === null && n > 1; pick.current.click(); } };
  const cur = photos[open], q = sharpness(cur, lay.photo);

  return (
    <div>
      <input ref={pick} type="file" multiple={n > 1} accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-label="Choose photos" onChange={(e) => add(Array.from(e.target.files || []))} />
      {n > 1 && (
        <div className="mb-3 grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(n, 6)}, minmax(0, 1fr))` }}>
          {photos.map((p, i) => (
            <button key={i} type="button" onClick={() => (p ? setOpen(i) : choose(i))} aria-label={p ? `Position photo ${i + 1}` : `Add photo ${i + 1}`}
              className={`relative overflow-hidden rounded-lg border-2 ${i === open && p ? 'border-sky-600' : 'border-line'} ${p ? '' : 'border-dashed bg-paper'}`} style={{ aspectRatio: String(aspect) }}>
              {p && urls[p.id] ? <Cropped p={p} url={urls[p.id]} /> : <span className="grid h-full place-items-center text-xs font-semibold text-ink-soft">{i + 1}</span>}
            </button>
          ))}
        </div>
      )}
      {cur && urls[cur.id] ? (
        <>
          <Cropper key={`${open}-${cur.id}`} crop={cur} url={urls[cur.id]} aspect={aspect} shape={spec.window} onChange={(c) => onPhotos(photos.map((p, i) => (i === open ? c : p)))} />
          {q && <p className={`mt-2 text-sm ${q.level === 'soft' ? 'text-rose-700' : q.level === 'ok' ? 'text-ink-soft' : 'text-leaf-700'}`} role="status">{q.text}</p>}
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className="btn-secondary btn-sm" onClick={() => choose(open)}>Change photo</button>
            {n > 1 && added < n && <button type="button" className="btn-secondary btn-sm" onClick={() => choose(null)}>Add more photos</button>}
            <button type="button" className="btn-ghost btn-sm" onClick={() => onPhotos(photos.map((p, i) => (i === open ? null : p)))}>Remove</button>
          </div>
        </>
      ) : (
        <button type="button" disabled={!!busy} onClick={() => choose(n > 1 ? null : 0)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); target.current = n > 1 ? null : 0; add(Array.from(e.dataTransfer.files)); }}
          className="flex w-full flex-col items-center gap-1 rounded-2xl border-2 border-dashed border-sky-300 bg-sky-50 px-4 py-9 text-center transition hover:border-sky-500 disabled:opacity-70">
          <svg viewBox="0 0 24 24" className="h-9 w-9 text-sky-600" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 7h3l2-3h6l2 3h3v13H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" /></svg>
          <span className="text-[15px] font-semibold text-sky-700">{busy || (n > 1 ? `Add your photos (${added} of ${n})` : 'Add your photo')}</span>
          <span className="text-xs text-ink-soft">JPG or PNG from your phone or computer. Only you and our team see it.</span>
        </button>
      )}
      {busy && cur && <p className="mt-2 text-sm text-ink-soft" role="status">{busy}</p>}
      {err && <p role="alert" className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{err}</p>}
    </div>
  );
}

const Cropped = ({ p, url }: { p: PhotoCrop; url: string }) => <img src={url} alt="" draggable={false} className="pointer-events-none absolute max-w-none select-none" style={{ width: `${100 / p.w}%`, height: `${100 / p.h}%`, left: `${(-p.x / p.w) * 100}%`, top: `${(-p.y / p.h) * 100}%` }} />;

function Cropper({ crop, url, aspect, shape, onChange }: { crop: PhotoCrop; url: string; aspect: number; shape?: string; onChange: (c: PhotoCrop) => void }) {
  const box = useRef<HTMLDivElement>(null), live = useRef(crop), pts = useRef(new Map<number, { x: number; y: number }>()), pinch = useRef(0);
  live.current = crop;
  const zoom = zoomOf(crop);
  const apply = (z: number, cx: number, cy: number) => onChange({ ...live.current, ...cropFor(live.current.pw, live.current.ph, aspect, z, cx, cy) });
  const move = (dx: number, dy: number) => { const c = live.current, r = box.current!.getBoundingClientRect(); apply(zoomOf(c), c.x + c.w / 2 - (dx / r.width) * c.w, c.y + c.h / 2 - (dy / r.height) * c.h); };
  const span = () => { const [a, b] = [...pts.current.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
  const w = 100, h = 100 / aspect;
  return (
    <div>
      <div ref={box} tabIndex={0} role="group" aria-label="Position the photo. Drag it, or use the arrow keys." className="relative mx-auto w-full max-w-[340px] cursor-grab touch-none overflow-hidden rounded-xl bg-mist active:cursor-grabbing" style={{ aspectRatio: String(aspect) }}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); pinch.current = span(); }}
        onPointerMove={(e) => {
          const p = pts.current.get(e.pointerId); if (!p) return;
          const dx = e.clientX - p.x, dy = e.clientY - p.y; pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pts.current.size >= 2) { const s = span(), c = live.current; if (pinch.current > 0 && s > 0) apply(Math.min(5, Math.max(1, zoomOf(c) * (s / pinch.current))), c.x + c.w / 2, c.y + c.h / 2); pinch.current = s; } else move(dx, dy);
        }}
        onPointerUp={(e) => { pts.current.delete(e.pointerId); pinch.current = 0; }} onPointerCancel={(e) => { pts.current.delete(e.pointerId); pinch.current = 0; }}
        onKeyDown={(e) => { const s = 8, m: Record<string, [number, number]> = { ArrowLeft: [s, 0], ArrowRight: [-s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }; if (m[e.key]) { e.preventDefault(); move(...m[e.key]); } }}>
        <Cropped p={crop} url={url} />
        <svg viewBox={`0 0 ${w} ${h}`} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden><path fillRule="evenodd" fill="rgba(255,255,255,0.78)" d={`M0 0H${w}V${h}H0z${shapePath(shape, 0, 0, w, h)}`} /><path d={shapePath(shape, 0, 0, w, h)} fill="none" stroke="#2EA7E0" strokeWidth={0.9} /></svg>
      </div>
      <label className="mx-auto mt-3 flex max-w-[340px] items-center gap-3 text-sm"><span className="shrink-0 text-ink-soft">Zoom</span><input type="range" min={1} max={4} step={0.02} value={Math.min(4, zoom)} className="w-full accent-sky-600" onChange={(e) => { const c = live.current; apply(Number(e.target.value), c.x + c.w / 2, c.y + c.h / 2); }} aria-label="Zoom" /></label>
      <p className="mt-1 text-center text-xs text-ink-faint">Drag the photo to move it</p>
    </div>
  );
}
