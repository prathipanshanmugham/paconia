import Link from 'next/link';
export const metadata = { title: 'Preparing your files', description: 'How to send photos and print files to Paconia for frames, labels, boxes and laser work.' };
const PHOTO: [string, string][] = [['Send the original', 'Use the photo from your camera or gallery. Photos sent over WhatsApp become small; if that is all you have, send it as a document.'], ['Size', 'A phone photo is large enough for every frame up to A4. The frame page tells you if a photo is too small for the size you chose.'], ['Faces near the edge', 'Leave some space around people. You can move and zoom the photo inside the frame before you order.'], ['Names', 'Type names and dates exactly as you want them, in English or Tamil. They are cut into the frame and cannot be changed later.']];
const PRINT: [string, string][] = [['File type', 'PDF is best. AI, EPS, CDR, PSD, SVG and large PNG or JPG files also work.'], ['Sharpness', 'Photos at 300 dpi at their final size. Logos as AI, EPS, SVG or PDF stay sharp at any size.'], ['Extra edge', 'Let the background run 2 mm past the cut line on every side, so no white edge shows.'], ['Safe area', 'Keep text and logos 3 mm inside the cut line. The smallest text we suggest is 6 pt.'], ['Colour', 'Use CMYK. Very bright greens and blues print a little duller than on a screen.'], ['Fonts', 'Turn text into outlines, or send the fonts.'], ['Clear, kraft, silver and black material', 'We print white under your colours so they stay bright. Tell us if a part should stay see-through.'], ['Laser cutting', 'Cut lines as a thin red line, engraving as solid black, both as vectors. The smallest detail is about 0.5 mm.']];
const List = ({ rows }: { rows: [string, string][] }) => <dl className="mt-4 divide-y divide-line border-y border-line">{rows.map(([k, v]) => <div key={k} className="grid gap-1 py-4 sm:grid-cols-[190px_1fr]"><dt className="font-semibold">{k}</dt><dd className="text-ink-soft">{v}</dd></div>)}</dl>;
export default function Guide() {
  return (
    <div className="wrap max-w-3xl py-8 lg:py-14">
      <h1 className="text-[2.1rem] sm:text-[2.6rem]">Preparing your files</h1><p className="mt-2 text-ink-soft">Not sure? Send what you have. Our designer checks every file and sends you a proof before anything is printed.</p>
      <h2 className="mt-11 text-2xl">For photo frames</h2><List rows={PHOTO} /><h2 className="mt-11 text-2xl">For labels, boxes, cards and laser work</h2><List rows={PRINT} />
      <div className="mt-10 flex flex-wrap gap-3"><Link href="/shop/photo-frames" className="btn-primary btn-lg">Make a photo frame</Link><Link href="/shop" className="btn-secondary btn-lg">All products</Link></div>
    </div>
  );
}
