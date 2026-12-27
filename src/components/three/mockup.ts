import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { DESIGN_FOR_SHAPE, canvas, drawArt, drawEngraving, engraveInk, fitText, paintSurface, surfaceOf, type Design, type Surface } from './textures';
import { PX, capOf, circle, glossy, metal, plain, printed, rim, rrect, shadowy, shine, slab, spot, stock, streak, tex } from './kit';
import { photoFrame } from './frame3d';
import { FRAME_FONTS, type FrameConfig, type FrameSize, type FrameSpec } from '@/lib/frames';

/* Units: 1 = 1 cm. Product sizes come in mm. */

export type MockupSpec = {
  shape: string; w: number; h: number; d?: number; round?: boolean; hex?: boolean;
  material?: string; finish?: string; logo?: HTMLImageElement | null; design?: Design;
  /** Label size on a pouch, mm. */
  lw?: number; lh?: number;
  /** Add-ons chosen, so the picture matches the order. Left out = show the product fully dressed, for catalogue pictures. */
  extras?: string[];
  /** Words typed for engraved and laser-cut products. */
  words?: { text1?: string; text2?: string; font?: string };
  /** Photo frames: options, chosen size and the pictures (null = nothing added in that place yet). */
  frame?: { cfg: FrameConfig; size: FrameSize; spec: FrameSpec }; photos?: (HTMLImageElement | null)[];
};

/* ---------------- product builders ---------------- */

export { loadFonts } from './textures';
const has = (p: MockupSpec, code: string) => !p.extras || p.extras.includes(code);
const fontOf = (p: MockupSpec) => (p.words?.font ? FRAME_FONTS[p.words.font] : undefined);

function jarWithLabel(p: MockupSpec, sf: { surface: Surface; base: string }) {
  const lw = p.w / 10, lh = p.h / 10;
  const R = Math.min(6, Math.max(2.6, lw / (2 * Math.PI * 0.55)));
  const H = Math.max(lh * 1.55, R * 2.3);
  const g = new THREE.Group();
  const prof: THREE.Vector2[] = [];
  const steps = 24;
  prof.push(new THREE.Vector2(0.001, 0));
  for (let i = 0; i <= steps; i++) { const t = i / steps; prof.push(new THREE.Vector2(R * (t < 0.06 ? 0.9 + t * 1.6 : 1), t * H * 0.92)); }
  prof.push(new THREE.Vector2(R * 0.82, H * 0.95), new THREE.Vector2(R * 0.82, H));
  const glass = new THREE.MeshPhysicalMaterial({ color: '#ffffff', transmission: 1, thickness: 0.4, roughness: 0.03, ior: 1.5, transparent: true, specularIntensity: 1, envMapIntensity: 1.2 });
  g.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 96), glass));
  const oil = new THREE.MeshPhysicalMaterial({ color: '#e8a91c', emissive: '#5a3300', emissiveIntensity: 0.25, roughness: 0.18, clearcoat: 0.6 });
  const fill = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.94, R * 0.9, H * 0.8, 72), oil); fill.position.y = H * 0.41; g.add(fill);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.88, R * 0.88, H * 0.12, 72), metal('#e0bd66', 0.34)); lid.position.y = H * 1.04; g.add(lid);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.86, R * 0.88, 0.05, 72), metal('#ecca78', 0.26)); top.position.y = H * 1.1; g.add(top);
  // label: a curved strip on the jar; round labels get a circular cut-out
  const arc = Math.min(lw / R, Math.PI * 1.9);
  const t = printed(lw, lh, sf.surface, sf.base, p.design || 'oil', p.logo);
  let alpha: THREE.Texture | null = null;
  if (p.round) { const c = canvas(512, 512), x = c.getContext('2d')!; x.fillStyle = '#000'; x.fillRect(0, 0, 512, 512); x.fillStyle = '#fff'; x.beginPath(); x.arc(256, 256, 254, 0, Math.PI * 2); x.fill(); alpha = new THREE.CanvasTexture(c); }
  const lm = stock(sf.surface, sf.base, p.finish, t);
  if (alpha) { lm.alphaMap = alpha; lm.transparent = true; lm.alphaTest = 0.5; }
  const label = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.012, R * 1.012, lh, 128, 1, true, -arc / 2, arc), lm);
  label.position.y = H * 0.44; label.rotation.y = Math.PI / 2 * 0; g.add(label);
  g.rotation.y = -0.18; g.add(spot(R * 1.9, R * 1.9, { round: true, halo: 1.6, dark: 0.55 })); // label turned towards the default camera
  return g;
}

/** Artwork with an even white edge, cut to its own outline, the way die-cut stickers are made. */
function dieCut(w: number, h: number, sf: { surface: Surface; base: string }, logo?: HTMLImageElement | null, round?: boolean) {
  const k = Math.min(PX * 1.6, 1100 / Math.max(w, h)), c = canvas(w * k, h * k), x = c.getContext('2d')!, m = Math.min(c.width, c.height), edge = m * 0.045;
  const art = canvas(c.width, c.height), a = art.getContext('2d')!;
  if (logo) { const s = Math.min((c.width - 2 * edge - 2) / logo.width, (c.height - 2 * edge - 2) / logo.height); a.drawImage(logo, (c.width - logo.width * s) / 2, (c.height - logo.height * s) / 2, logo.width * s, logo.height * s); }
  else { a.beginPath(); round || Math.abs(w - h) < 0.1 ? a.arc(c.width / 2, c.height / 2, m / 2 - edge, 0, Math.PI * 2) : a.roundRect(edge, edge, c.width - 2 * edge, c.height - 2 * edge, m * 0.2); a.clip(); a.fillStyle = '#b4532a'; a.fillRect(0, 0, c.width, c.height); drawArt(a, c.width, c.height, 'sticker', sf.surface, null); }
  // white backing: the artwork's silhouette, grown outwards
  const sil = canvas(c.width, c.height), z = sil.getContext('2d')!; z.drawImage(art, 0, 0); z.globalCompositeOperation = 'source-in'; z.fillStyle = sf.surface === 'kraft' ? sf.base : '#ffffff'; z.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 40; i++) { const t = (i / 40) * Math.PI * 2; x.drawImage(sil, Math.cos(t) * edge * 0.9, Math.sin(t) * edge * 0.9); }
  x.drawImage(sil, 0, 0); x.drawImage(art, 0, 0);
  return { c, k };
}
function stickers(p: MockupSpec, sf: { surface: Surface; base: string }) {
  const w = p.w / 10, h = p.h / 10, g = new THREE.Group(), { c } = dieCut(w, h, sf, p.logo, p.round), map = tex(c);
  // its shadow has the same outline
  const pad = 1.18, sc = canvas(c.width * pad * 0.5, c.height * pad * 0.5), x = sc.getContext('2d')!; x.shadowColor = '#0b1a20'; x.shadowBlur = Math.min(sc.width, sc.height) * 0.05; x.shadowOffsetX = 3000; x.drawImage(c, (sc.width - c.width / 2) / 2 - 3000, (sc.height - c.height / 2) / 2, c.width / 2, c.height / 2);
  const shade = tex(sc), top = stock(sf.surface === 'clear' ? 'pp' : sf.surface, sf.base, p.finish || 'gloss', map); top.transparent = true; top.alphaTest = 0.4;
  const poses = [[0, 0, -0.16], [w * 0.92, -h * 0.34, 0.42], [-w * 0.86, h * 0.42, -0.62]];
  poses.forEach(([px, pz, ry], i) => {
    const s = new THREE.Group(), face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), top), sh = new THREE.Mesh(new THREE.PlaneGeometry(w * pad, h * pad), new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false, opacity: 0.45 }));
    face.rotation.x = sh.rotation.x = -Math.PI / 2; face.position.y = 0.05; sh.position.set(-0.07, 0.01, 0.06); face.userData.noCast = sh.userData.noCast = sh.userData.noFrame = true; sh.renderOrder = -1; s.add(face, sh);
    s.position.set(px, (2 - i) * 0.09, pz); s.rotation.y = ry; g.add(s);
  });
  return g;
}

function stickerSheet(p: MockupSpec, sf: { surface: Surface; base: string }) {
  const w = Math.max(10.5, p.w / 10 * 3.4), h = Math.max(14.8, p.h / 10 * 4.4), g = new THREE.Group();
  const c = canvas(w * 40, h * 40), x = c.getContext('2d')!;
  paintSurface(x, c.width, c.height, sf.surface === 'clear' ? 'paper' : sf.surface, sf.base);
  if (p.logo) { const cols = 3, rows = 4; for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { x.save(); x.translate((c.width / cols) * i, (c.height / rows) * j); drawArt(x, c.width / cols, c.height / rows, 'sticker', sf.surface, p.logo); x.restore(); } }
  else drawArt(x, c.width, c.height, 'sheet', sf.surface, null);
  const top = stock(sf.surface === 'clear' ? 'pp' : sf.surface, sf.base, p.finish, tex(c));
  const side = new THREE.MeshStandardMaterial({ color: '#f1f0ec', roughness: 0.7 });
  const a = slab(rrect(w, h, 0.25), 0.02, top, side); a.position.y = 0.06; a.rotation.y = -0.18; g.add(a);
  const b = slab(rrect(w, h, 0.25), 0.02, top, side); b.position.set(-w * 0.45, 0, -h * 0.12); b.rotation.y = 0.22; g.add(b);
  return g;
}

function box(p: MockupSpec, sf: { surface: Surface; base: string }) {
  const L = p.w / 10, W = (p.d || p.w) / 10, H = p.h / 10;
  const design = p.design || 'skincare';
  const face = (wc: number, hc: number, f: 'front' | 'side' | 'back', seed: number) => stock(sf.surface, sf.base, p.finish, printed(wc, hc, sf.surface, sf.base, design, p.logo, f, seed));
  // BoxGeometry groups: +x, -x, +y, -y, +z, -z
  const mats = [face(W, H, 'side', 2), face(W, H, 'side', 3), face(L, W, 'side', 4), stock(sf.surface, sf.base, 'none', plain(sf.surface, sf.base, 5)), face(L, H, 'front', 6), face(L, H, 'back', 8)];
  const geo = new RoundedBoxGeometry(L, H, W, 3, Math.min(0.05, L * 0.01));
  const m = new THREE.Mesh(geo, mats); m.position.y = H / 2;
  const g = new THREE.Group(); g.add(m);
  // tuck line on the lid
  const line = new THREE.Mesh(new THREE.BoxGeometry(L * 0.96, 0.004, 0.01), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.18 })); line.position.set(0, H + 0.002, W / 2 - 0.25); g.add(line);
  g.rotation.y = -0.45; g.add(spot(L, W, { halo: 1.5, dark: 0.55 }));
  return g;
}

function sleeve(p: MockupSpec, sf: { surface: Surface; base: string }) {
  const L = p.w / 10, W = (p.d || p.w * 0.6) / 10, H = Math.max(3, p.h / 10 * 0.35);
  const g = new THREE.Group();
  const tray = new THREE.Mesh(new RoundedBoxGeometry(L, H, W, 2, 0.04), stock('whitekraft', '#f1ede4', 'none', plain('whitekraft', '#f1ede4'))); tray.position.y = H / 2; g.add(tray);
  const sw = Math.min(L * 0.55, p.h / 10);
  const art = (wc: number, hc: number, f: 'front' | 'side' | 'back') => stock(sf.surface, sf.base, p.finish, printed(wc, hc, sf.surface, sf.base, p.design || 'bakery', p.logo, f));
  const hidden = new THREE.MeshBasicMaterial({ visible: false });
  const s = new THREE.Mesh(new THREE.BoxGeometry(sw, H + 0.06, W + 0.06), [hidden, hidden, art(sw, W, 'front'), art(sw, W, 'side'), art(sw, H, 'side'), art(sw, H, 'back')]);
  s.position.y = H / 2; g.add(s);
  g.rotation.y = -0.5; g.add(spot(L, W, { halo: 1.4, dark: 0.5 }));
  return g;
}

function hangTags(p: MockupSpec, sf: { surface: Surface; base: string }) {
  const w = p.w / 10, h = p.h / 10, g = new THREE.Group();
  const s = new THREE.Shape(), c = Math.min(w, h) * 0.18;
  s.moveTo(-w / 2, -h / 2); s.lineTo(w / 2, -h / 2); s.lineTo(w / 2, h / 2 - c); s.lineTo(w / 2 - c, h / 2); s.lineTo(-w / 2 + c, h / 2); s.lineTo(-w / 2, h / 2 - c); s.closePath();
  const hole = new THREE.Path(); hole.absarc(0, h / 2 - c * 0.9, Math.min(w, h) * 0.05, 0, Math.PI * 2, true); s.holes.push(hole);
  const top = stock(sf.surface, sf.base, p.finish, printed(w, h, sf.surface, sf.base, p.design || 'tag', p.logo));
  const edge = new THREE.MeshStandardMaterial({ color: sf.surface === 'kraft' ? '#b8905f' : '#efeae0', roughness: 0.9 });
  const twine = new THREE.MeshStandardMaterial({ color: '#c9b08a', roughness: 1 });
  const hy = h / 2 - c * 0.9, hr = Math.min(w, h) * 0.05;
  [[0, 0, -0.12], [w * 0.82, -h * 0.16, 0.34]].forEach(([px, pz, ry], i) => {
    const t = slab(s, 0.045, top, edge); t.position.set(px, (1 - i) * 0.05, pz); t.rotation.y = ry; g.add(t);
    if (has(p, 'eyelet')) { const e = new THREE.Mesh(new THREE.TorusGeometry(hr * 1.25, hr * 0.42, 12, 40), metal('#e2c27a', 0.28)); e.rotation.x = Math.PI / 2; e.scale.z = 0.6; e.position.set(0, 0.05, -hy); t.add(e); }
    if (!has(p, 'string')) return;
    const pts = [new THREE.Vector3(0, 0.06, -hy), new THREE.Vector3(0.6, 0.15, -hy - 1.2), new THREE.Vector3(-0.4, 0.1, -hy - 3), new THREE.Vector3(1.4, 0.05, -hy - 4.5), new THREE.Vector3(2.6, 0.03, -hy - 5.4)];
    const str = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.045, 8), twine);
    const sg = new THREE.Group(); sg.add(str); sg.position.copy(t.position); sg.rotation.y = ry; g.add(sg);
  });
  return g;
}

function cards(p: MockupSpec, sf: { surface: Surface; base: string }, kind: 'card' | 'bizcard' | 'invite') {
  const w = p.w / 10, h = p.h / 10, g = new THREE.Group();
  const shape = p.round || (p.extras?.includes('corners') && kind === 'bizcard') ? rrect(w, h, Math.min(w, h) * 0.12) : rrect(w, h, 0.03);
  if (kind === 'invite' && p.extras?.includes('lace')) { // a row of small cut-outs along every edge
    const step = 0.55, m = 0.42, put = (x: number, y: number, r: number) => { const q = new THREE.Path(); q.absarc(x, y, r, 0, Math.PI * 2, true); shape.holes.push(q); };
    const nx = Math.round((w - 2 * m) / step), ny = Math.round((h - 2 * m) / step);
    for (let i = 0; i <= nx; i++) for (const y of [-h / 2 + m, h / 2 - m]) put(-w / 2 + m + ((w - 2 * m) * i) / nx, y, i % 2 ? 0.1 : 0.17);
    for (let i = 1; i < ny; i++) for (const x of [-w / 2 + m, w / 2 - m]) put(x, -h / 2 + m + ((h - 2 * m) * i) / ny, i % 2 ? 0.1 : 0.17);
  }
  const design: Design = p.design || (kind === 'bizcard' ? 'card' : kind === 'invite' ? 'wedding' : 'thanks');
  const front = stock(sf.surface, sf.base, p.finish, printed(w, h, sf.surface, sf.base, design, p.logo, 'front'));
  const back = stock(sf.surface, sf.base, p.finish, printed(w, h, sf.surface, sf.base, design, null, 'back'));
  const edge = new THREE.MeshStandardMaterial({ color: sf.surface === 'black' ? '#202022' : sf.surface === 'kraft' ? '#b98b5c' : '#f3f2ee', roughness: 0.85 });
  const t = 0.035;
  if (kind === 'invite' && !has(p, 'envelope')) {
    const a = slab(shape, t, front, edge), b = slab(shape, t, back, edge); b.position.set(w * 0.55, 0, -h * 0.1); b.rotation.y = 0.26; a.position.y = 0.05; a.rotation.y = -0.1; g.add(b, a); return g;
  }
  if (kind === 'invite') {
    const ew = w * 1.06, eh = h * 1.06;
    const ec = canvas(ew * PX, eh * PX), x = ec.getContext('2d')!, W = ec.width, EH = ec.height; paintSurface(x, W, EH, 'textured', '#ecdfc6', 17);
    // folded sides and the pointed flap of a real envelope
    x.strokeStyle = 'rgba(96,74,40,0.35)'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, EH); x.lineTo(W * 0.47, EH * 0.52); x.lineTo(W * 0.53, EH * 0.52); x.lineTo(W, EH); x.stroke();
    x.save(); x.shadowColor = 'rgba(60,42,16,0.5)'; x.shadowBlur = W * 0.02; x.shadowOffsetY = W * 0.006; x.fillStyle = '#f0e4cc'; x.beginPath(); x.moveTo(-10, -10); x.lineTo(W + 10, -10); x.lineTo(W + 10, 0); x.lineTo(W * 0.54, EH * 0.56); x.quadraticCurveTo(W / 2, EH * 0.6, W * 0.46, EH * 0.56); x.lineTo(-10, 0); x.fill(); x.restore();
    const env = stock('textured', '#ecdfc6', 'none', tex(ec)), e = slab(rrect(ew, eh, 0.08), 0.06, env, new THREE.MeshStandardMaterial({ color: '#dccba9', roughness: 0.9 })); e.position.set(w * 0.42, 0, -h * 0.13); e.rotation.y = 0.2; g.add(e);
    const c1 = slab(shape, t, front, edge); c1.position.set(-w * 0.16, 0.07, h * 0.06); c1.rotation.y = -0.12; g.add(c1);
    return g;
  }
  const n = kind === 'bizcard' ? 14 : 6;
  for (let i = 0; i < n; i++) { const c = slab(shape, t, i === n - 1 ? front : back, edge, i === 0); c.position.set((i % 2) * 0.03, i * t, (i % 3) * 0.02); c.rotation.y = -0.15 + (i % 3) * 0.006; g.add(c); }
  const flipped = slab(shape, t, kind === 'bizcard' ? back : front, edge); flipped.position.set(w * 0.95, 0, h * 0.35); flipped.rotation.y = 0.32; g.add(flipped);
  return g;
}

/** A plain zip pouch, filled, with a printed label stuck on. */
function pouch(p: MockupSpec, sf: { surface: Surface; base: string }) {
  const W = p.w / 10, H = p.h / 10, D = (p.d || p.w * 0.45) / 10, g = new THREE.Group();
  const swell = (u: number, v: number) => { // u, v from 0 to 1 across the pouch
    const across = Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2)), seal = v > 0.84 ? 0 : v > 0.62 ? 0.5 + 0.5 * Math.cos(((v - 0.62) / 0.22) * Math.PI) : 1;
    return (D / 2) * across * (0.42 + 0.58 * Math.pow(1 - v, 0.7)) * seal + 0.02;
  };
  const sheet = (w: number, h: number, y0: number, off: number, mat: THREE.Material) => {
    const geo = new THREE.PlaneGeometry(w, h, 56, 56), pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i) + h / 2 + y0; pos.setY(i, y); pos.setZ(i, swell(x / W + 0.5, y / H) + off); }
    geo.computeVertexNormals(); return new THREE.Mesh(geo, mat);
  };
  const skin = () => {
    const c = canvas(W * PX, H * PX), x = c.getContext('2d')!; paintSurface(x, c.width, c.height, sf.surface, sf.base);
    const line = (y: number, a: number, lw: number) => { x.strokeStyle = `rgba(0,0,0,${a})`; x.lineWidth = c.height * lw; x.beginPath(); x.moveTo(0, c.height * y); x.lineTo(c.width, c.height * y); x.stroke(); };
    line(0.022, 0.07, 0.03); line(0.108, 0.2, 0.004); line(0.121, 0.12, 0.004); line(0.114, 0.05, 0.012);
    for (const q of [0, 1]) { x.fillStyle = 'rgba(0,0,0,0.3)'; x.beginPath(); x.moveTo(q * c.width, c.height * 0.058); x.lineTo(q ? c.width * 0.975 : c.width * 0.025, c.height * 0.066); x.lineTo(q * c.width, c.height * 0.074); x.fill(); }
    const e = x.createLinearGradient(0, 0, c.width, 0); e.addColorStop(0, 'rgba(0,0,0,0.16)'); e.addColorStop(0.05, 'rgba(0,0,0,0)'); e.addColorStop(0.95, 'rgba(0,0,0,0)'); e.addColorStop(1, 'rgba(0,0,0,0.16)'); x.fillStyle = e; x.fillRect(0, 0, c.width, c.height);
    const m = stock(sf.surface, sf.base, 'matte', tex(c)); m.side = THREE.DoubleSide; return m;
  };
  g.add(sheet(W, H, 0, 0, skin())); const back = sheet(W, H, 0, 0, skin()); back.rotation.y = Math.PI; g.add(back);
  const lw = Math.min(W * 0.82, (p.lw || p.w * 0.72) / 10), lh = Math.min(H * 0.62, (p.lh || p.h * 0.5) / 10), y0 = Math.max(H * 0.1, H * 0.4 - lh / 2);
  const lab = stock('pp', '#fbfbfb', p.finish || 'matte', printed(lw, lh, 'pp', '#fbfbfb', p.design || 'spice', p.logo)); g.add(sheet(lw, lh, y0, 0.035, lab));
  const gus = new THREE.Mesh(new THREE.CircleGeometry(1, 48), stock(sf.surface, sf.base, 'none', plain(sf.surface, sf.base))); gus.rotation.x = -Math.PI / 2; gus.position.y = 0.01; gus.scale.set(W / 2, D / 2, 1); g.add(gus);
  g.rotation.y = -0.35; g.add(spot(W * 0.95, D, { round: true, halo: 1.5, dark: 0.55 }));
  return g;
}

function acrylicSign(p: MockupSpec, sf: { surface: Surface; base: string }) {
  const w = p.w / 10, h = p.h / 10, g = new THREE.Group();
  const fixed = has(p, 'standoff'), desk = !fixed && has(p, 'stand');
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(w * 4, h * 4), new THREE.ShadowMaterial({ opacity: 0.16 })); wall.visible = !desk;
  wall.position.set(0, h * 0.75, fixed ? -0.8 : 0.02); wall.receiveShadow = true; wall.userData.noFrame = true; wall.userData.noCast = true; g.add(wall);
  const slabM = stock(sf.surface, sf.base, 'gloss', sf.surface === 'acrylic-clear' ? null : plain(sf.surface, sf.base));
  const clear = sf.surface === 'acrylic-clear', panel = clear ? new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.3), [rim(), rim(), rim(), rim(), slabM, slabM]) : new THREE.Mesh(new RoundedBoxGeometry(w, h, 0.3, 3, 0.04), slabM); panel.position.set(0, h * 0.75, 0.2); g.add(panel);
  if (clear) { const gl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), shine()); gl.position.set(0, h * 0.75, 0.353); gl.userData.noCast = true; g.add(gl); }
  const st = streak(w, h, clear ? 1.6 : 0.8); st.position.set(0, h * 0.75, 0.358); g.add(st);
  const k = Math.min(64, 1800 / Math.max(w, h)), c = canvas(w * k, h * k), x = c.getContext('2d')!; drawEngraving(x, c.width, c.height, 'sign', engraveInk(sf.surface, sf.base), p.logo, p.words, fontOf(p));
  const print = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex(c), transparent: true, roughness: 1, depthWrite: false })); print.userData.noCast = true;
  print.position.set(0, h * 0.75, 0.356); g.add(print);
  if (desk) { // two slotted feet hold the plate a little off the table
    for (const sx of [-1, 1]) { const foot = new THREE.Mesh(new RoundedBoxGeometry(0.5, Math.min(1.6, h * 0.3), 4.2, 2, 0.08), new THREE.MeshPhysicalMaterial({ color: '#d7e6ec', roughness: 0.1, transparent: true, opacity: 0.55, clearcoat: 1 })); foot.position.set(sx * w * 0.3, h * 0.25 + 0.1, 0.1); g.add(foot, spot(0.5, 4.2, { halo: 0.8, dark: 0.4, dx: sx * w * 0.3 })); }
    g.position.y = -(h * 0.25 - Math.min(0.8, h * 0.15)); g.rotation.x = 0; const lift = new THREE.Group(); lift.add(g); return lift;
  }
  g.userData.noFloor = true;
  if (!fixed) return g;
  const R = Math.min(0.6, h * 0.075), ins = Math.max(R * 1.7, 0.9);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sy]) => { const x0 = sx * (w / 2 - ins), y0 = h * 0.75 + sy * (h / 2 - ins), so = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.96, R * 0.96, 0.9, 40), metal('#d5d8dc', 0.24)); so.rotation.x = Math.PI / 2; so.position.set(x0, y0, -0.4); const cap = capOf(R, 0.34); cap.position.set(x0, y0, 0.35); g.add(so, cap); });
  return g;
}

function cakeTopper(p: MockupSpec, sf: { surface: Surface; base: string }) {
  const w = p.w / 10, h = p.h / 10, g = new THREE.Group();
  const R = Math.max(w * 0.6, 8);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.25, R * 1.2, 0.4, 64), glossy('#f4f4f2', 0.2)); plate.position.y = 0.2; g.add(plate);
  const cake = new THREE.Mesh(new THREE.CylinderGeometry(R, R, R * 0.7, 64), new THREE.MeshPhysicalMaterial({ color: '#f6dfe8', roughness: 0.75, sheen: 0.6, sheenColor: new THREE.Color('#ffffff') })); cake.position.y = 0.4 + R * 0.35; g.add(cake);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.004, R * 1.004, R * 0.12, 64, 1, true), new THREE.MeshPhysicalMaterial({ color: '#d9a3b6', roughness: 0.5, sheen: 0.8, sheenColor: new THREE.Color('#fff') })); band.position.y = 0.4 + R * 0.12; g.add(band);
  for (let i = 0; i < 18; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(R * 0.07, 16, 12), new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.6 })); const a = (i / 18) * Math.PI * 2; b.position.set(Math.cos(a) * R * 0.92, 0.4 + R * 0.7, Math.sin(a) * R * 0.92); g.add(b); }
  const c = canvas(w * 60, h * 60), x = c.getContext('2d')!; x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
  const m = Math.min(c.width, c.height), t1 = p.words?.text1?.trim() || (p.words?.text2 ? '' : 'Happy'), t2 = p.words?.text2?.trim() || (p.words?.text1 ? '' : 'Birthday'), F = fontOf(p) || FRAME_FONTS.script;
  if (p.logo) { const lw = p.logo.width, lh = p.logo.height, s = Math.min(c.width * 0.9 / lw, c.height * 0.8 / lh); x.filter = 'grayscale(1) contrast(4) invert(1)'; x.drawImage(p.logo, (c.width - lw * s) / 2, (c.height - lh * s) / 2, lw * s, lh * s); x.filter = 'none'; }
  else {
    // letters are thickened and joined by a bar, the way toppers are really cut so they stay in one piece
    x.fillStyle = '#fff'; x.strokeStyle = '#fff'; x.lineJoin = 'round'; x.lineWidth = m * 0.017;
    const put = (t: string, y: number, size: number) => { const wd = fitText(x, t, c.width / 2, y, size, c.width * 0.94, F.weight, F.css); x.strokeText(t, c.width / 2, y); return wd; };
    if (t1 && t2) { put(t1, c.height * 0.25, m * 0.46); const wd = put(t2, c.height * 0.64, m * 0.5); x.fillRect(c.width / 2 - wd * 0.46, c.height * 0.8, wd * 0.92, m * 0.042); }
    else { const wd = put(t1 || t2, c.height * 0.48, m * 0.7); x.fillRect(c.width / 2 - wd * 0.46, c.height * 0.76, wd * 0.92, m * 0.06); }
    x.fillRect(c.width * 0.18, c.height * 0.82, m * 0.05, c.height * 0.18); x.fillRect(c.width * 0.82 - m * 0.05, c.height * 0.82, m * 0.05, c.height * 0.18);
  }
  const alpha = new THREE.CanvasTexture(c);
  const tm = stock(sf.surface === 'acrylic-clear' ? 'mirror-gold' : sf.surface, sf.base, 'gloss', null);
  if (sf.surface === 'acrylic' ) tm.color.set(sf.base);
  tm.alphaMap = alpha; tm.alphaTest = 0.5; tm.side = THREE.DoubleSide;
  const edgeM = tm.clone(); edgeM.color.multiplyScalar(0.7); edgeM.roughness = 0.4;
  const top = 0.4 + R * 0.7;
  for (let k = 0; k < 8; k++) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), k === 0 || k === 7 ? tm : edgeM); pl.position.set(0, top + h * 0.5 + 2.2, -k * 0.04); pl.castShadow = k === 0; g.add(pl); }
  [-0.3, 0.3].forEach((sx) => { const st = new THREE.Mesh(new THREE.BoxGeometry(0.25, 3.2, 0.25), tm.clone()); (st.material as THREE.MeshPhysicalMaterial).alphaMap = null; (st.material as THREE.MeshPhysicalMaterial).alphaTest = 0; st.position.set(sx * w, top + 1.1, -0.1); g.add(st); });
  g.rotation.y = -0.15;
  return g;
}

function leatherTags(p: MockupSpec, sf: { surface: Surface; base: string }) {
  const w = p.w / 10, h = p.h / 10, g = new THREE.Group(), wide = w > h * 1.2, m = Math.min(w, h), r = m * 0.085, inset = m * 0.24;
  const mark = (x: CanvasRenderingContext2D, W: number, H: number, ink: string) => { // the engraving keeps clear of the ring
    const z = has(p, 'keyring') || p.extras?.includes('rivet') ? (inset + r * 1.6) / (wide ? w : h) : 0; x.save(); if (wide) { x.translate(W * z, 0); drawEngraving(x, W * (1 - z) * 0.96, H, 'leather', ink, p.logo, p.words, fontOf(p)); } else { x.translate(0, H * z); drawEngraving(x, W, H * (1 - z) * 0.97, 'leather', ink, p.logo, p.words, fontOf(p)); } x.restore();
  };
  const k = Math.min(160, 1400 / Math.max(w, h)), c = canvas(w * k, h * k), x = c.getContext('2d')!; paintSurface(x, c.width, c.height, 'leather', sf.base); x.globalAlpha = 0.85; mark(x, c.width, c.height, engraveInk('leather', sf.base)); x.globalAlpha = 1;
  const e = m * 0.07 * k; x.setLineDash([e * 0.75, e * 0.55]); x.lineCap = 'round'; x.strokeStyle = 'rgba(243,229,205,0.8)'; x.lineWidth = e * 0.2; x.beginPath(); x.roundRect(e, e, c.width - 2 * e, c.height - 2 * e, m * 0.16 * k); x.stroke();
  const bc = canvas(c.width / 2, c.height / 2), bx = bc.getContext('2d')!; bx.fillStyle = '#fff'; bx.fillRect(0, 0, bc.width, bc.height); mark(bx, bc.width, bc.height, '#000000');
  const top = stock('leather', sf.base, 'none', tex(c)); top.bumpMap = new THREE.CanvasTexture(bc); top.bumpScale = 3;
  const edge = new THREE.MeshStandardMaterial({ color: new THREE.Color(sf.base).multiplyScalar(0.55), roughness: 0.7 });
  const shape = rrect(w, h, m * 0.2), hx = wide ? -w / 2 + inset : 0, hy = wide ? 0 : h / 2 - inset;
  const ringed = has(p, 'keyring'), rivet = !!p.extras?.includes('rivet'), hole = new THREE.Path(); hole.absarc(hx, hy, r, 0, Math.PI * 2, true); if (ringed) shape.holes.push(hole);
  [[0, 0, -0.14], [w * (wide ? 0.42 : 1.12), wide ? -h * 1.3 : -h * 0.1, 0.24]].forEach(([px, pz, ry]) => {
    const t = slab(shape, 0.28, top, edge); t.position.set(px, 0, pz); t.rotation.y = ry; g.add(t);
    if (rivet) { const rv = new THREE.Mesh(new THREE.SphereGeometry(r * 0.95, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), metal('#d8b25c', 0.26)); rv.scale.y = 0.45; rv.position.set(ringed ? -hx * (wide ? 1 : 0) : hx, 0.28, ringed ? (wide ? 0 : hy) : -hy); t.add(rv); }
    if (!ringed) return;
    const R = m * 0.34, ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.075, 16, 72), metal('#dfe2e5', 0.22)), ring2 = ring.clone(); // split ring lying through the hole
    ring.rotation.x = Math.PI / 2 - 0.1; ring2.rotation.x = Math.PI / 2 - 0.1; ring2.position.y = 0.09;
    const rg = new THREE.Group(); rg.add(ring, ring2, spot(R * 2, R * 2, { round: true, halo: 0.5, dark: 0.22 })); rg.position.set(wide ? hx - R * 0.96 : hx, 0.14, wide ? 0 : -(hy + R * 0.96)); t.add(rg);
  });
  return g;
}

function hexagon(w: number) { const s = new THREE.Shape(); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3, x = (Math.cos(a) * w) / 2, y = (Math.sin(a) * w) / 2; i ? s.lineTo(x, y) : s.moveTo(x, y); } s.closePath(); return s; }

function coasters(p: MockupSpec, sf: { surface: Surface; base: string }) {
  const w = p.w / 10, h = p.h / 10, g = new THREE.Group();
  const s = sf.surface === 'mdf' || sf.surface === 'ply' ? sf.surface : 'mdf';
  const c = canvas(w * PX, h * PX), x = c.getContext('2d')!; paintSurface(x, c.width, c.height, s, sf.base); x.globalAlpha = 0.9; drawEngraving(x, c.width, c.height, 'cafe', engraveInk(s, sf.base), p.logo, p.words, fontOf(p)); x.globalAlpha = 1;
  const bc = canvas(256, 256), bx = bc.getContext('2d')!; bx.fillStyle = '#fff'; bx.fillRect(0, 0, 256, 256); drawEngraving(bx, 256, 256, 'cafe', '#000000', p.logo, p.words, fontOf(p));
  const top = stock(s, sf.base, 'none', tex(c)); top.bumpMap = new THREE.CanvasTexture(bc); top.bumpScale = 2.5;
  const edge = new THREE.MeshStandardMaterial({ color: new THREE.Color(sf.base).multiplyScalar(0.8), roughness: 0.85 });
  const cork = new THREE.MeshStandardMaterial({ map: plain('kraft', '#a77a4a', 21), roughness: 1 });
  const shape = p.round ? circle(w / 2) : p.hex ? hexagon(w) : rrect(w, h, 0.6);
  const poses = [[0, 0, 0, 0], [w * 1.05, 0, h * 0.2, 0.3], [w * 0.95, 0.45, h * 0.15, 0.1], [w * 0.95, 0.9, h * 0.1, 0.5]];
  poses.forEach(([px, py, pz, ry]) => {
    const lift = has(p, 'cork') ? 0.14 : 0;
    if (lift) { const base = slab(shape, lift, cork, cork); base.position.set(px, py, pz); base.rotation.y = ry; g.add(base); }
    const t = slab(shape, 0.32, top, edge); t.position.set(px, py + lift, pz); t.rotation.y = ry; g.add(t);
  });
  const mug = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.27, w * 0.24, w * 0.55, 48, 1, true), glossy('#f3efe7', 0.25)); body.position.y = w * 0.275; (body.material as THREE.Material).side = THREE.DoubleSide; mug.add(body);
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(w * 0.26, 48), new THREE.MeshPhysicalMaterial({ color: '#3b2314', roughness: 0.15 })); coffee.rotation.x = -Math.PI / 2; coffee.position.y = w * 0.5; mug.add(coffee);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(w * 0.13, w * 0.03, 12, 32, Math.PI * 1.3), glossy('#f3efe7', 0.25)); handle.position.set(w * 0.3, w * 0.28, 0); handle.rotation.z = -Math.PI * 0.65; mug.add(handle);
  mug.position.set(w * 0.95, 1.35, h * 0.1); g.add(mug);
  g.rotation.y = -0.2;
  return g;
}

/** Default camera angle per product: low for jars and pouches, high for flat print. */
export const VIEWS: Record<string, { azimuth: number; elevation: number }> = {
  labels: { azimuth: -0.35, elevation: 0.2 }, pouch: { azimuth: -0.4, elevation: 0.2 }, acrylic: { azimuth: -0.4, elevation: 0.12 },
  topper: { azimuth: -0.35, elevation: 0.24 }, box: { azimuth: -0.55, elevation: 0.4 }, sleeve: { azimuth: -0.5, elevation: 0.5 },
  coaster: { azimuth: -0.5, elevation: 0.62 }, sticker: { azimuth: -0.3, elevation: 0.95 }, stickersheet: { azimuth: -0.25, elevation: 1.0 },
  tag: { azimuth: -0.35, elevation: 0.9 }, card: { azimuth: -0.3, elevation: 0.98 }, bizcard: { azimuth: -0.35, elevation: 0.86 },
  frame: { azimuth: -0.42, elevation: 0.1 }, invite: { azimuth: -0.3, elevation: 0.9 }, leather: { azimuth: -0.35, elevation: 0.82 },
};

/** Builds the product model for a spec. Returns a group resting on y = 0. */
export function buildProduct(p: MockupSpec): THREE.Group {
  const sf = surfaceOf(p.material);
  const spec = { ...p, design: p.design || DESIGN_FOR_SHAPE[p.shape] };
  let g: THREE.Group;
  switch (p.shape) {
    case 'labels': g = jarWithLabel(spec, sf); break;
    case 'sticker': g = stickers(spec, sf); break;
    case 'stickersheet': g = stickerSheet(spec, sf); break;
    case 'box': g = box(spec, sf); break;
    case 'sleeve': g = sleeve(spec, sf); break;
    case 'tag': g = hangTags(spec, sf); break;
    case 'card': g = cards(spec, sf, 'card'); break;
    case 'bizcard': g = cards(spec, sf, 'bizcard'); break;
    case 'invite': g = cards(spec, sf, 'invite'); break;
    case 'pouch': g = pouch(spec, sf); break;
    case 'acrylic': g = acrylicSign(spec, sf); break;
    case 'topper': g = cakeTopper(spec, sf); break;
    case 'leather': g = leatherTags(spec, sf); break;
    case 'coaster': g = coasters(spec, sf); break;
    case 'frame': g = photoFrame(spec); break;
    default: g = box(spec, sf);
  }
  shadowy(g);
  // rest on the ground and centre horizontally
  const bb = framedBox(g), c = bb.getCenter(new THREE.Vector3());
  const wrap = new THREE.Group(); g.position.x -= c.x; g.position.z -= c.z; g.position.y -= bb.min.y; wrap.add(g);
  wrap.userData.view = VIEWS[p.shape];
  return wrap;
}

/** Bounds of everything that should be in frame (skips shadow catchers). */
export function framedBox(o: THREE.Object3D) {
  o.updateWorldMatrix(true, true);
  const box = new THREE.Box3(), walk = (n: THREE.Object3D) => {
    if (n.userData.noFrame || !n.visible) return;
    const m = n as THREE.Mesh;
    if (m.isMesh && m.geometry) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld)); }
    n.children.forEach(walk);
  };
  walk(o); return box;
}

/** Corners of every visible part, for fitting the picture tightly. */
export function framedPoints(o: THREE.Object3D) {
  o.updateWorldMatrix(true, true);
  const out: THREE.Vector3[] = [], walk = (n: THREE.Object3D) => {
    if (n.userData.noFrame || !n.visible) return;
    const m = n as THREE.Mesh;
    if (m.isMesh && m.geometry) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox!; for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) out.push(new THREE.Vector3(x, y, z).applyMatrix4(m.matrixWorld)); }
    n.children.forEach(walk);
  };
  walk(o); return out;
}

/* ---------------- folding box (scroll story) ---------------- */

const ease = (a: number, b: number, t: number) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };

/** A tuck-end box made of hinged panels. setFold(0) = printed flat sheet lying on the table; setFold(1) = closed box. */
export function buildFoldingBox(L = 7, W = 7, H = 7, logo?: HTMLImageElement | null) {
  const sf = { surface: 'paper' as Surface, base: '#ffffff' };
  const inner = new THREE.MeshStandardMaterial({ map: plain('whitekraft', '#efe9dc', 31), roughness: 0.95, side: THREE.BackSide });
  const outer = (wc: number, hc: number, f: 'front' | 'side' | 'back' | 'plain') => {
    const t = f === 'plain' ? plain('paper', '#efe2d3', 9) : printed(wc, hc, sf.surface, sf.base, 'skincare', logo, f);
    const m = stock('card', '#ffffff', 'matte', t); m.side = THREE.FrontSide; return m;
  };
  const panel = (w: number, h: number, mat: THREE.Material, ox = 0, oy = 0) => {
    const geo = new THREE.PlaneGeometry(w, h); geo.translate(w / 2 + ox, h / 2 + oy, 0);
    const grp = new THREE.Group(); const a = new THREE.Mesh(geo, mat), b = new THREE.Mesh(geo, inner); a.castShadow = b.castShadow = true; grp.add(a, b); return grp;
  };
  const gW = Math.min(1.2, W * 0.2), tuck = Math.min(1.6, W * 0.3), dust = W * 0.45;
  const F = panel(L, H, outer(L, H, 'front'));
  const S1 = new THREE.Group(); S1.position.x = L; S1.add(panel(W, H, outer(W, H, 'side'))); F.add(S1);
  const B = new THREE.Group(); B.position.x = W; B.add(panel(L, H, outer(L, H, 'back'))); S1.add(B);
  const S2 = new THREE.Group(); S2.position.x = L; S2.add(panel(W, H, outer(W, H, 'side'))); B.add(S2);
  const G = new THREE.Group(); G.add(panel(gW, H, outer(gW, H, 'plain'), -gW, 0)); F.add(G);
  const lidMat = outer(L, W, 'side'); if (lidMat.map) { lidMat.map.center.set(0.5, 0.5); lidMat.map.rotation = Math.PI; }
  const lid = new THREE.Group(); lid.position.y = H; lid.add(panel(L, W, lidMat)); B.add(lid);
  const tk = new THREE.Group(); tk.position.y = W; tk.add(panel(L, tuck, outer(L, tuck, 'plain'))); lid.add(tk);
  const d1 = new THREE.Group(); d1.position.y = H; d1.add(panel(W, dust, outer(W, dust, 'plain'))); S1.add(d1);
  const d2 = new THREE.Group(); d2.position.y = H; d2.add(panel(W, dust, outer(W, dust, 'plain'))); S2.add(d2);
  const bottom = new THREE.Group(); bottom.add(panel(L, W, outer(L, W, 'plain'), 0, -W)); F.add(bottom);
  const root = new THREE.Group(); root.add(F);
  const flatW = gW + 2 * L + 2 * W, flatH = H + W + tuck + W;
  const holder = new THREE.Group(); holder.add(root);
  shadowy(holder);
  const bb = new THREE.Box3(), c = new THREE.Vector3();
  const setFold = (t: number) => {
    const walls = ease(0.3, 0.6, t) * Math.PI / 2;
    S1.rotation.y = walls; B.rotation.y = walls; S2.rotation.y = walls; G.rotation.y = -walls * 0.98;
    bottom.rotation.x = ease(0.55, 0.68, t) * Math.PI / 2;
    d1.rotation.x = -ease(0.66, 0.76, t) * Math.PI / 2 * 0.98; d2.rotation.x = -ease(0.68, 0.78, t) * Math.PI / 2 * 0.98;
    lid.rotation.x = -ease(0.76, 0.9, t) * Math.PI / 2;
    tk.rotation.x = -ease(0.86, 0.97, t) * Math.PI / 2 * 0.97;
    root.rotation.x = -Math.PI / 2 * (1 - ease(0.12, 0.36, t));
    root.rotation.y = -0.65 * ease(0.4, 1, t);
    // keep it resting on the table, centred
    root.position.set(0, 0, 0); holder.updateMatrixWorld(true);
    bb.makeEmpty(); root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); bb.union(m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld)); } });
    bb.getCenter(c); root.position.set(-c.x, -bb.min.y + 0.002, -c.z);
  };
  setFold(0);
  return { group: holder, setFold, size: Math.max(flatW, flatH) };
}
