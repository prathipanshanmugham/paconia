import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { frameLayout, standoffs, type FrameLayout, type FrameSpec } from '@/lib/frames';
import { FRAME_LOOK, frameMarks, frameText } from '@/lib/frameArt';
import { canvas, paintSurface, surfaceOf } from './textures';
import { capOf, metal, plain, rim, shine, spot, stock, streak, tex } from './kit';
import type { MockupSpec } from './mockup';

/** An opening, drawn the way three.js wants it (y up, centimetres, centred on the frame). */
function outline(shape: string | undefined, L: FrameLayout, i: number, P: typeof THREE.Shape | typeof THREE.Path = THREE.Path) {
  const v = L.windows[i], H = L.outer.h, x = (a: number) => (v.x + a * v.w - L.outer.w / 2) / 10, y = (b: number) => (H - v.y - b * v.h) / 10, w = v.w / 10, h = v.h / 10;
  const s = new P() as THREE.Shape;
  if (shape === 'round') s.absellipse(x(0.5), y(0.5), w / 2, h / 2, 0, Math.PI * 2, false, 0);
  else if (shape === 'arch') { s.moveTo(x(0), y(1)); s.lineTo(x(1), y(1)); s.lineTo(x(1), y(0) - w / 2); s.absellipse(x(0.5), y(0) - w / 2, w / 2, w / 2, 0, Math.PI, false, 0); s.lineTo(x(0), y(1)); }
  else if (shape === 'heart') {
    s.moveTo(x(0.5), y(1)); const c = (a: number, b: number, d: number, e: number, f: number, g: number) => s.bezierCurveTo(x(a), y(b), x(d), y(e), x(f), y(g));
    c(0.42, 0.9, 0, 0.66, 0, 0.31); c(0, 0.1, 0.14, 0, 0.28, 0); c(0.4, 0, 0.47, 0.07, 0.5, 0.15); c(0.53, 0.07, 0.6, 0, 0.72, 0); c(0.86, 0, 1, 0.1, 1, 0.31); c(1, 0.66, 0.58, 0.9, 0.5, 1);
  } else {
    const r = shape === 'rounded' ? Math.min(w, h) * 0.09 : 0.0001, l = x(0), t = y(0), R = x(1), b = y(1);
    s.moveTo(l + r, b); s.lineTo(R - r, b); s.absarc(R - r, b + r, r, -Math.PI / 2, 0, false); s.lineTo(R, t - r); s.absarc(R - r, t - r, r, 0, Math.PI / 2, false); s.lineTo(l + r, t); s.absarc(l + r, t - r, r, Math.PI / 2, Math.PI, false); s.lineTo(l, b + r); s.absarc(l + r, b + r, r, Math.PI, Math.PI * 1.5, false);
  }
  return s;
}

/** The engraving on a clear sheet, k pixels per mm. */
function inkLayer(L: FrameLayout, spec: FrameSpec, k: number, colour: string, knock: string) {
  const c = canvas(L.outer.w * k, L.outer.h * k), x = c.getContext('2d')!;
  x.scale(k, k); x.lineCap = 'round'; x.lineJoin = 'round';
  for (const m of frameMarks(L, spec.design, standoffs(L, spec))) {
    const p = new Path2D(m.d);
    if (m.fill) { x.fillStyle = colour; x.fill(p); }
    else { const out = (m.stroke || 0) < 0; x.globalCompositeOperation = out ? 'destination-out' : 'source-over'; x.strokeStyle = out ? knock : colour; x.lineWidth = Math.abs(m.stroke || 0.4); x.stroke(p); x.globalCompositeOperation = 'source-over'; }
  }
  x.fillStyle = colour; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (const t of frameText(L, spec)) { x.font = `${t.weight} ${t.size}px ${t.css}`; x.fillText(t.text, t.x, t.y, t.maxW); }
  return c;
}

function photoTexture(L: FrameLayout, spec: FrameSpec, i: number, img: HTMLImageElement | null | undefined, sampled: boolean, extra: number) {
  const v = L.windows[i], long = Math.max(v.w, v.h) + 2 * extra, k = Math.min(9, (L.n > 1 ? 900 : 1500) / long), c = canvas((v.w + 2 * extra) * k, (v.h + 2 * extra) * k), x = c.getContext('2d')!;
  x.imageSmoothingQuality = 'high'; x.fillStyle = '#e4ecef'; x.fillRect(0, 0, c.width, c.height);
  const crop = spec.photos?.[i];
  if (img && (crop || sampled)) {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, a = v.w / v.h, src = iw / ih;
    const f = crop && !sampled ? crop : src > a ? { x: (1 - a / src) / 2, y: 0, w: a / src, h: 1 } : { x: 0, y: (1 - src / a) / 2, w: 1, h: src / a };
    const bx = (extra / v.w) * f.w, by = (extra / v.h) * f.h;
    x.drawImage(img, f.x * iw, f.y * ih, f.w * iw, f.h * ih, 0, 0, c.width, c.height);
    x.drawImage(img, (f.x - bx) * iw, (f.y - by) * ih, (f.w + 2 * bx) * iw, (f.h + 2 * by) * ih, 0, 0, c.width, c.height);
  } else {
    x.fillStyle = '#4b6370'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `600 ${Math.min(c.width, c.height) * 0.11}px "Figtree Variable", sans-serif`;
    x.fillText(L.n > 1 ? `Photo ${i + 1}` : 'Your photo', c.width / 2, c.height / 2);
  }
  return tex(c);
}

const photoMat = (map: THREE.Texture, finish?: string) => new THREE.MeshPhysicalMaterial({ map, color: '#e9e9e9', roughness: finish === 'matte' ? 0.75 : 0.4, clearcoat: finish === 'matte' ? 0 : 0.4, clearcoatRoughness: 0.15 });
const quiet = <T extends THREE.Object3D>(o: T) => { o.traverse((c) => { c.userData.noCast = true; }); return o; };

/** A photo frame with the customer's pictures, pattern and lettering. */
export function photoFrame(p: MockupSpec) {
  const { cfg, size, spec } = p.frame!, L = frameLayout(cfg, size, spec), W = L.outer.w / 10, H = L.outer.h / 10, g = new THREE.Group(), body = new THREE.Group();
  const code = p.material || 'MDF-3', look = FRAME_LOOK[code] || FRAME_LOOK['MDF-3'], sampled = !(spec.photos || []).some(Boolean), caps = standoffs(L, spec);
  const k = Math.min(8, 2048 / Math.max(L.outer.w, L.outer.h));
  if (cfg.build === 'window') {
    const { surface, base } = surfaceOf(code), T = 0.3;
    // front board with real openings
    const s = new THREE.Shape(), r = 0.25; s.moveTo(-W / 2 + r, 0); s.lineTo(W / 2 - r, 0); s.absarc(W / 2 - r, r, r, -Math.PI / 2, 0, false); s.lineTo(W / 2, H - r); s.absarc(W / 2 - r, H - r, r, 0, Math.PI / 2, false); s.lineTo(-W / 2 + r, H); s.absarc(-W / 2 + r, H - r, r, Math.PI / 2, Math.PI, false); s.lineTo(-W / 2, r); s.absarc(-W / 2 + r, r, r, Math.PI, Math.PI * 1.5, false);
    L.windows.forEach((_, i) => s.holes.push(outline(spec.window, L, i)));
    const geo = new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1, curveSegments: 48 }), uv = geo.attributes.uv as THREE.BufferAttribute, pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / W + 0.5, pos.getY(i) / H);
    const c = canvas(L.outer.w * k, L.outer.h * k), x = c.getContext('2d')!, ink = inkLayer(L, spec, k, look.ink, look.front);
    paintSurface(x, c.width, c.height, surface, look.front || base, 13);
    x.save(); x.shadowColor = 'rgba(70,36,10,0.55)'; x.shadowBlur = 0.9 * k; x.globalAlpha = 0.92; x.drawImage(ink, 0, 0); x.restore();
    const b = canvas(c.width / 2, c.height / 2), bx = b.getContext('2d')!; bx.fillStyle = '#fff'; bx.fillRect(0, 0, b.width, b.height); bx.drawImage(ink, 0, 0, b.width, b.height);
    const front = stock(surface, look.front, 'none', tex(c)); front.bumpMap = new THREE.CanvasTexture(b); front.bumpScale = 2; front.roughness = 0.7;
    const burnt = new THREE.MeshStandardMaterial({ color: look.edge, roughness: 0.95 }); burnt.color.multiplyScalar(0.55);
    body.add(new THREE.Mesh(geo, [front, burnt]));
    // photo and clear cover behind each opening
    L.windows.forEach((v, i) => {
      const e = 3, w = (v.w + 2 * e) / 10, h = (v.h + 2 * e) / 10, cx = (v.x + v.w / 2 - L.outer.w / 2) / 10, cy = (L.outer.h - v.y - v.h / 2) / 10;
      const ph = new THREE.Mesh(new THREE.PlaneGeometry(w, h), photoMat(photoTexture(L, spec, i, p.photos?.[i], sampled, e), p.finish)); ph.position.set(cx, cy, -0.1); quiet(ph); ph.receiveShadow = true; body.add(ph);
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), shine()); gl.position.set(cx, cy, -0.02); gl.renderOrder = 3; body.add(quiet(gl)); const st = streak(w, h); st.position.set(cx, cy, -0.015); body.add(st);
    });
    const back = new THREE.Mesh(new RoundedBoxGeometry(W - 0.1, H - 0.1, 0.3, 2, 0.05), stock('mdf', '#c49a6a', 'none', plain('mdf', '#b98d5d', 5))); back.position.set(0, H / 2, -0.33); body.add(back);
  } else {
    const { surface, base } = surfaceOf(code), clear = surface === 'acrylic-clear', T = 0.3, F = 0.2, gap = 0.03;
    const panel = (depth: number, face: THREE.Material, side: THREE.Material) => new THREE.Mesh(new THREE.BoxGeometry(W, H, depth), [side, side, side, side, face, face]);
    // back panel
    const face = clear ? new THREE.MeshPhysicalMaterial({ color: '#eef7fa', roughness: 0.05, transparent: true, opacity: 0.16, clearcoat: 1, envMapIntensity: 1.2, depthWrite: false }) : stock(surface, base, 'gloss', surface.startsWith('mirror') ? null : plain(surface, base));
    const bk = panel(T, face, clear ? rim() : (() => { const m = stock(surface, base, 'gloss', null); m.color.set(base); return m; })()); bk.position.set(0, H / 2, -T / 2); body.add(bk);
    L.windows.forEach((v, i) => {
      const sh = outline(spec.window, L, i, THREE.Shape), geo = new THREE.ShapeGeometry(sh, 48), uv = geo.attributes.uv as THREE.BufferAttribute, pos = geo.attributes.position as THREE.BufferAttribute;
      for (let j = 0; j < uv.count; j++) uv.setXY(j, (pos.getX(j) * 10 + L.outer.w / 2 - v.x) / v.w, 1 - (L.outer.h - pos.getY(j) * 10 - v.y) / v.h);
      const ph = new THREE.Mesh(geo, photoMat(photoTexture(L, spec, i, p.photos?.[i], sampled, 0), p.finish)); ph.position.z = gap / 2; quiet(ph); body.add(ph);
      if (clear) { const rv = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#f6f6f3', roughness: 0.9, side: THREE.BackSide })); rv.position.z = gap / 2 - 0.005; body.add(rv); }
    });
    // clear front with the frosted engraving on it
    const fr = panel(F, shine(1.15), rim()); fr.position.set(0, H / 2, gap + F / 2); fr.renderOrder = 4; body.add(quiet(fr)); const st = streak(W, H); st.position.set(0, H / 2, gap + F + 0.002); body.add(st);
    const ink = tex(inkLayer(L, spec, k, look.ink, look.front)), fm = new THREE.MeshStandardMaterial({ map: ink, transparent: true, roughness: 1, depthWrite: false });
    const eg = new THREE.Mesh(new THREE.PlaneGeometry(W, H), fm); eg.position.set(0, H / 2, gap + F + 0.004); eg.renderOrder = 6; body.add(quiet(eg));
    const steel = metal('#dadde0', 0.2);
    for (const c of caps) { const cx = (c.x - L.outer.w / 2) / 10, cy = (L.outer.h - c.y) / 10, R = c.r / 10; const post = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.96, R * 0.96, 1.6, 40), steel); post.rotation.x = Math.PI / 2; post.position.set(cx, cy, -T - 0.8); body.add(post); const cap = capOf(R, 0.4); cap.position.set(cx, cy, gap + F); body.add(cap); }
  }
  g.add(body);
  if (spec.mount === 'stand' || !spec.mount) {
    const lean = 0.15, out = 0.44, hinge = H * 0.66, len = (hinge * Math.cos(lean)) / Math.cos(out - lean), legW = Math.min(W * 0.34, 7), bz = cfg.build === 'window' ? -0.5 : -0.32;
    const leg = new THREE.Group(), mat = cfg.build === 'window' ? stock('mdf', '#c49a6a', 'none', plain('mdf', '#b98d5d', 5)) : code === 'ACR-3-CLR' ? new THREE.MeshPhysicalMaterial({ color: '#dcebf0', roughness: 0.1, transparent: true, opacity: 0.4, clearcoat: 1 }) : new THREE.MeshPhysicalMaterial({ color: '#2a2c2e', roughness: 0.55 });
    const m = new THREE.Mesh(new RoundedBoxGeometry(legW, len, 0.22, 2, 0.05), mat); m.position.y = -len / 2; leg.add(m); leg.position.set(0, hinge, bz); leg.rotation.x = out; body.add(leg);
    body.rotation.x = -lean; const sp = spot(W, 0.9, { halo: 1.4, dark: 0.55 }); g.add(sp); const foot = spot(legW, 0.5, { halo: 1.2, dark: 0.35, dz: -Math.sin(out - lean) * len }); g.add(foot);
  } else {
    const back = cfg.build === 'float' ? -1.9 : -0.55;
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(W * 5, H * 5), new THREE.ShadowMaterial({ opacity: 0.2 })); wall.position.set(0, H / 2, back); wall.receiveShadow = true; wall.userData.noFrame = true; wall.userData.noCast = true; g.add(wall);
    g.userData.noFloor = true;
  }
  return g;
}
