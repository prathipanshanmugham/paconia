import * as THREE from 'three';
import { bumpFor, canvas, drawArt, paintSurface, type Design, type Surface } from './textures';

/* Shared pieces for the 3D products. Units: 1 = 1 cm. */

export const PX = 64; // texture pixels per cm

export function tex(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
export function printed(wCm: number, hCm: number, surface: Surface, base: string, design: Design, logo?: HTMLImageElement | null, face: 'front' | 'side' | 'back' = 'front', seed = 7) {
  const cap = 1600, s = Math.min(PX, cap / Math.max(wCm, hCm));
  const c = canvas(wCm * s, hCm * s), ctx = c.getContext('2d')!;
  paintSurface(ctx, c.width, c.height, surface, base, seed);
  drawArt(ctx, c.width, c.height, design, surface, logo, face);
  return tex(c);
}
export function plain(surface: Surface, base: string, seed = 11) {
  const c = canvas(512, 512); paintSurface(c.getContext('2d')!, 512, 512, surface, base, seed);
  const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
export function bump(surface: Surface, repeat = 4) {
  const t = new THREE.CanvasTexture(bumpFor(surface)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); return t;
}

/** A believable physical material for a print surface + finish. */
export function stock(surface: Surface, base: string, finish: string | undefined, map?: THREE.Texture | null): THREE.MeshPhysicalMaterial {
  const gloss = finish === 'gloss', soft = finish === 'soft', matte = finish === 'matte';
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: map || null, roughness: 0.85, metalness: 0 });
  switch (surface) {
    case 'kraft': case 'whitekraft': m.roughness = 0.95; m.bumpMap = bump(surface, 3); m.bumpScale = 0.6; break;
    case 'textured': m.roughness = 0.95; m.bumpMap = bump('textured', 5); m.bumpScale = 0.8; break;
    case 'silver': m.metalness = 0.85; m.roughness = 0.28; break;
    case 'holo': m.metalness = 0.55; m.roughness = 0.2; m.iridescence = 1; m.iridescenceIOR = 1.6; m.iridescenceThicknessRange = [200, 900]; break;
    case 'black': m.roughness = 0.6; break;
    case 'clear': m.transparent = true; m.roughness = 0.15; m.clearcoat = 1; m.clearcoatRoughness = 0.05; break;
    case 'acrylic-clear': Object.assign(m, { transparent: true, opacity: 0.18, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02, specularIntensity: 1, envMapIntensity: 1.6, depthWrite: false }); break;
    case 'acrylic': m.roughness = 0.12; m.clearcoat = 0.7; m.clearcoatRoughness = 0.05; m.envMapIntensity = 0.55; break;
    case 'mirror-gold': m.map = map || plain('mirror-gold', '#d4af37'); m.metalness = 0.55; m.roughness = 0.2; m.color.set('#fff2d2'); m.envMapIntensity = 1.25; m.clearcoat = 0.6; m.clearcoatRoughness = 0.05; break;
    case 'mirror-silver': m.map = map || plain('mirror-silver', '#d9dde2'); m.metalness = 0.55; m.roughness = 0.14; m.envMapIntensity = 1.25; m.clearcoat = 0.6; m.clearcoatRoughness = 0.05; break;
    case 'mdf': case 'ply': m.roughness = 0.82; m.bumpMap = bump(surface, 2); m.bumpScale = 0.3; break;
    case 'leather': m.roughness = 0.58; m.sheen = 0.35; m.sheenRoughness = 0.5; m.sheenColor = new THREE.Color('#ffe2c4'); m.bumpMap = bump('leather', 6); m.bumpScale = 0.5; break;
    default: m.roughness = 0.78;
  }
  if (['paper', 'card', 'pp', 'kraft', 'whitekraft', 'textured', 'black', 'clear'].includes(surface)) {
    if (gloss) { m.roughness = 0.35; m.clearcoat = 0.9; m.clearcoatRoughness = 0.08; }
    if (matte) { m.roughness = 0.7; }
    if (soft) { m.roughness = 0.92; m.sheen = 0.5; m.sheenRoughness = 0.9; m.sheenColor = new THREE.Color('#ffffff'); }
    if (surface === 'pp') { m.roughness = gloss ? 0.3 : 0.5; m.clearcoat = Math.max(m.clearcoat, 0.4); }
  }
  return m;
}
export const metal = (color = '#c9ccd1', rough = 0.3) => new THREE.MeshPhysicalMaterial({ color, metalness: 0.94, roughness: rough, envMapIntensity: 1.35, emissive: color, emissiveIntensity: 0.12 });
/** A metal wall cap with a bevelled edge, facing +z. */
export function capOf(R: number, depth: number) {
  const steel = metal('#e6e9eb', 0.24), pts = [[0.001, 0], [R, 0], [R, depth - R * 0.16], [R * 0.84, depth], [0.001, depth]].map(([a, b]) => new THREE.Vector2(a, b));
  const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 48), steel); m.rotation.x = Math.PI / 2; m.userData.noReceive = true; return m;
}
export const glossy = (color: string, rough = 0.35) => new THREE.MeshPhysicalMaterial({ color, roughness: rough, clearcoat: 0.5 });

export function shadowy(o: THREE.Object3D) { o.traverse((c) => { if ((c as THREE.Mesh).isMesh && !c.userData.noCast) { c.castShadow = true; c.receiveShadow = !c.userData.noReceive; } }); return o; }

const h2 = (v: number) => v / 2;
/** Soft dark edge where something touches the surface under it. halo = how far it spreads, cm. */
export function spot(w: number, d: number, o: { round?: boolean; halo?: number; dark?: number; dx?: number; dz?: number; /** Outline to follow, y up, centred on the piece. */ line?: THREE.Vector2[] } = {}) {
  const h = o.halo ?? 1.3, k = 220 / (Math.max(w, d) + 2 * h), c = canvas(Math.max(8, (w + 2 * h) * k), Math.max(8, (d + 2 * h) * k)), x = c.getContext('2d')!, m = h * k;
  x.shadowColor = '#0b1a20'; x.shadowBlur = m * 0.9; x.shadowOffsetX = 2000; x.fillStyle = '#000'; x.beginPath();
  if (o.line) o.line.forEach((q, i) => (i ? x.lineTo(m + (q.x + w / 2) * k - 2000, m + (h2(d) - q.y) * k) : x.moveTo(m + (q.x + w / 2) * k - 2000, m + (h2(d) - q.y) * k)));
  else o.round ? x.ellipse(m + (w * k) / 2 - 2000, m + (d * k) / 2, (w * k) / 2, (d * k) / 2, 0, 0, Math.PI * 2) : x.rect(m - 2000, m, w * k, d * k); x.fill();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w + 2 * h, d + 2 * h), new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, depthWrite: false, opacity: o.dark ?? 0.5 }));
  mesh.rotation.x = -Math.PI / 2; mesh.position.set(o.dx || 0, 0.003, o.dz || 0); mesh.userData.noCast = true; mesh.userData.noFrame = true; mesh.renderOrder = -1;
  return mesh;
}
/** Only the reflection of the room, laid over whatever is behind it. This is how thin clear acrylic looks. */
export const shine = (strength = 1) => new THREE.MeshPhysicalMaterial({ color: '#000000', roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 0.3 * strength, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
/** Bright polished edge of clear acrylic. */
export const rim = () => new THREE.MeshPhysicalMaterial({ color: '#cfe4ea', roughness: 0.12, clearcoat: 1, transparent: true, opacity: 0.62, envMapIntensity: 1.2 });
/** A soft streak of window light across a glossy front. */
export function streak(w: number, h: number, strength = 1) {
  const c = canvas(256, (256 * h) / w), x = c.getContext('2d')!, g = x.createLinearGradient(0, 0, c.width, c.height * 0.55);
  for (const [t, a] of [[0.18, 0], [0.3, 0.17], [0.42, 0.1], [0.46, 0], [0.5, 0], [0.53, 0.08], [0.6, 0]] as const) g.addColorStop(t, `rgba(255,255,255,${a * strength})`);
  x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, depthWrite: false })); m.userData.noCast = true; m.renderOrder = 5; return m;
}

/** A flat extruded piece (sticker, tag, card…) whose top face carries `top`. Lies in XZ, top facing +Y. */
export function slab(shape: THREE.Shape, depth: number, top: THREE.Material, side: THREE.Material, shade = true) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 48 });
  g.computeBoundingBox();
  const bb = g.boundingBox!, uv = g.attributes.uv as THREE.BufferAttribute, pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) - bb.min.x) / (bb.max.x - bb.min.x), (pos.getY(i) - bb.min.y) / (bb.max.y - bb.min.y));
  const mesh = new THREE.Mesh(g, [top, side]);
  mesh.rotation.x = -Math.PI / 2; // shape XY -> ground XZ, extrusion goes up
  if (depth < 0.1) mesh.userData.noReceive = true; // paper is too thin for shadow maps; the soft edge below does the work
  const w = bb.max.x - bb.min.x, h = bb.max.y - bb.min.y, grp = new THREE.Group(); grp.add(mesh);
  const cx = (bb.min.x + bb.max.x) / 2, cy = (bb.min.y + bb.max.y) / 2;
  if (shade) grp.add(spot(w, h, { halo: 0.35 + Math.min(1, depth * 1.6), dark: 0.42, dx: cx - 0.06 - depth * 0.3, dz: -cy + 0.05, line: shape.getPoints(24).map((q) => new THREE.Vector2((q.x - cx) * 0.99, (q.y - cy) * 0.99)) }));
  return grp;
}
export function rrect(w: number, h: number, r: number) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  r = Math.min(r, w / 2, h / 2);
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
export function circle(r: number) { const s = new THREE.Shape(); s.absarc(0, 0, r, 0, Math.PI * 2, false); return s; }

