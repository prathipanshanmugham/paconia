/* eslint-disable @next/next/no-img-element */
import FrameArt from '@/components/FrameArt';
import ProductArt from '@/components/ProductArt';
import { productImage } from '@/lib/images';
import { fileUrl } from '@/lib/files';
import type { ProductConfig, Spec } from '@/lib/pricing';

/** Small picture of a cart or order line: the customer's own frame with their photos, or the product. */
export default function LinePicture({ product, spec, id, token, files = [], className = 'h-24 w-24' }: { product: { slug: string; shape: string; config: unknown } | null; spec: Spec | null; id: string; token?: string; files?: { id: string; mime: string }[]; className?: string }) {
  const cfg = product?.config as ProductConfig | undefined, size = cfg?.frame && spec && spec.size !== 'custom' ? cfg.sizes[spec.size] : null, img = product ? productImage(product.slug) : null, q = token ? `?t=${token}` : '', own = !size ? files.find((f) => /^image\/(png|jpe?g|webp|svg\+xml)$/.test(f.mime)) : undefined;
  return (
    <div className={`bg-studio relative grid shrink-0 place-items-center overflow-hidden rounded-xl ring-1 ring-line ${className}`}>
      {size && cfg?.frame ? <FrameArt cfg={cfg.frame} size={size} spec={spec!} material={spec!.material} src={(f) => fileUrl(f) + q} id={`p${id}`} className="h-full w-full p-1.5" />
        : img ? <img src={img.src} alt="" className="h-full w-full object-contain" /> : product ? <ProductArt shape={product.shape} className="h-full w-full" /> : <span className="text-xs text-ink-faint">Custom</span>}
      {own && <img src={fileUrl(own.id) + q} alt="Your file" className="absolute bottom-1 right-1 h-[42%] w-[42%] rounded-md border border-line bg-white object-contain p-0.5" />}
    </div>
  );
}
