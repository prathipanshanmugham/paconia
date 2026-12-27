"""Renders the 3D product stills used on cards and the home page (public/mockups/<slug>.webp).

Run the app first, then:
    pip install playwright pillow && playwright install chromium
    python3 scripts/render_mockups.py http://localhost:3000 [slug,slug,...]
New products show a simple drawing until a still exists. Real photos added in the Desk under Products always win.
"""
import asyncio, base64, io, os, sys
from playwright.async_api import async_playwright
from PIL import Image, ImageChops

BASE = sys.argv[1].rstrip('/') if len(sys.argv) > 1 else 'http://localhost:3000'
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'mockups')
# what each picture shows; words on frames and signs make the pictures easier to understand
SHOTS = {
    'product-labels': '', 'die-cut-stickers': '', 'sticker-sheets': '', 'product-boxes': '', 'box-sleeves': '', 'hang-tags': '', 'thank-you-cards': '', 'printed-pouches': '',
    'business-cards': '', 'invitations': '', 'acrylic-signs': '', 'cake-toppers': '', 'leather-tags': '', 'wood-coasters': '',
    'wooden-photo-frames': 'text1=Arun and Divya&text2=14 February 2027', 'acrylic-photo-frames': 'design=wedding&font=script&text1=Meera and Karthik',
    'collage-photo-frames': 'size=2&design=festival&text1=Our first year',
}
# frames on the home page shelf: public/frames/<name>.webp, cut close so they can stand on a line
SHELF = {
    'wedding': 'acrylic-photo-frames?size=3&design=wedding&font=script&border=medium&text1=Meera and Karthik&photo=1',
    'baby': 'wooden-photo-frames?size=1&design=baby&window=round&material=PLY-3&text1=Diya&text2=12 May 2026&photo=5',
    'family': 'collage-photo-frames?size=1&design=family&mount=stand&text1=The Rajan family',
    'festival': 'wooden-photo-frames?size=2&design=festival&orient=landscape&text1=Happy Pongal&photo=3',
    'office': 'acrylic-photo-frames?size=1&design=office&material=ACR-3-GLD&text1=Thank you, Ravi sir&photo=2',
}
SLUGS = sys.argv[2].split(',') if len(sys.argv) > 2 else list(SHOTS) + ['shelf']

async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        ctx = await b.new_context(viewport={'width': 800, 'height': 600}, device_scale_factor=2)
        if 'shelf' in SLUGS:
            SLUGS.remove('shelf')
            for name, q in SHELF.items():
                pg = await ctx.new_page()
                await pg.goto(f'{BASE}/render/{q}&az=-0.2&el=0.05'.replace(' ', '%20'), wait_until='load', timeout=180000)
                await pg.wait_for_function('window.__ready === true', timeout=120000)
                data = await pg.evaluate("document.querySelector('canvas').toDataURL('image/png')")
                im = Image.open(io.BytesIO(base64.b64decode(data.split(',')[1]))).convert('RGBA')
                x0, y0, x1, y1 = im.getchannel('A').point(lambda a: 255 if a > 235 else 0).getbbox()
                im = im.crop((max(0, x0 - 40), max(0, y0 - 6), min(im.width, x1 + 40), min(im.height, y1 + 14)))
                # let the shadow fade out instead of ending at the edge of the picture
                fade = Image.new('L', im.size, 255); px = fade.load()
                for x in range(38):
                    v = int(255 * (x / 38) ** 1.6)
                    for y in range(im.height): px[x, y] = v; px[im.width - 1 - x, y] = v
                im.putalpha(ImageChops.multiply(im.getchannel('A'), fade))
                path = os.path.join(OUT, '..', 'frames', f'{name}.webp'); im.save(path, 'WEBP', quality=84, method=6)
                print(name, im.size, os.path.getsize(path) // 1024, 'KB'); await pg.close()
        for s in SLUGS:
            pg = await ctx.new_page()
            await pg.goto(f'{BASE}/render/{s}?{SHOTS.get(s, "")}'.replace(' ', '%20'), wait_until='load', timeout=180000)
            try:
                await pg.wait_for_function('window.__ready === true', timeout=120000)
            except Exception:
                print(s, 'did not render'); await pg.close(); continue
            data = await pg.evaluate("document.querySelector('canvas').toDataURL('image/png')")
            im = Image.open(io.BytesIO(base64.b64decode(data.split(',')[1]))).convert('RGBA').resize((1200, 900), Image.LANCZOS)
            path = os.path.join(OUT, f'{s}.webp'); im.save(path, 'WEBP', quality=82, method=6)
            print(s, os.path.getsize(path) // 1024, 'KB'); await pg.close()
        await b.close()

asyncio.run(main())
