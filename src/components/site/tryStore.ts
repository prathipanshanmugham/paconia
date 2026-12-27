/** The photo or logo a visitor tried on the home page. It stays in their browser until they open a product, which then uses it. */
export type Tried = { file: File; url: string };
const kept: { photo: Tried | null; logo: Tried | null } = { photo: null, logo: null };
export const triedFile = (k: 'photo' | 'logo') => kept[k];
export function keepFile(k: 'photo' | 'logo', file: File): Tried { if (kept[k]) URL.revokeObjectURL(kept[k]!.url); return (kept[k] = { file, url: URL.createObjectURL(file) }); }
export const dropFile = (k: 'photo' | 'logo') => { kept[k] = null; };
