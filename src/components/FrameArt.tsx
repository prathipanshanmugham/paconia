import { frameLayout, shapePath, standoffs, type FrameConfig, type FrameSize, type FrameSpec } from '@/lib/frames';
import { FRAME_LOOK, frameMarks, frameText } from '@/lib/frameArt';

/** Flat front view of a photo frame with the customer's photos, pattern and lettering. Works without 3D and prints on job tickets. */
export default function FrameArt({ cfg, size, spec, material, src, sample, className = '', id = 'f' }: { cfg: FrameConfig; size: FrameSize; spec: FrameSpec; material: string; /** Address of an uploaded photo. */ src: (fileId: string) => string; /** Picture shown where no photo is added yet. */ sample?: string; className?: string; id?: string }) {
  const lay = frameLayout(cfg, size, spec), { w: W, h: H } = lay.outer, look = FRAME_LOOK[material] || FRAME_LOOK['MDF-3'];
  const caps = standoffs(lay, spec), marks = frameMarks(lay, spec.design, caps), texts = frameText(lay, spec);
  return (
    <svg viewBox={`-3 -3 ${W + 6} ${H + 6}`} className={className} role="img" aria-label={`Photo frame, ${Math.round(W)} × ${Math.round(H)} mm`}>
      <defs>{lay.windows.map((w, i) => <clipPath key={i} id={`${id}-w${i}`}><path d={shapePath(spec.window, w.x, w.y, w.w, w.h)} /></clipPath>)}</defs>
      <rect width={W} height={H} rx={2.5} fill={look.front} stroke={look.edge} strokeWidth={1.2} />
      <g fill={look.ink} stroke={look.ink} strokeLinecap="round" strokeLinejoin="round">
        {marks.map((m, i) => m.fill ? <path key={i} d={m.d} stroke="none" /> : <path key={i} d={m.d} fill="none" stroke={(m.stroke || 0) < 0 ? look.front : look.ink} strokeWidth={Math.abs(m.stroke || 0.4)} />)}
        {texts.map((t, i) => <text key={i} x={t.x} y={t.y} fontSize={t.size} fontWeight={t.weight} style={{ fontFamily: t.css }} textAnchor="middle" dominantBaseline="central" stroke="none">{t.text}</text>)}
      </g>
      {caps.map((c, i) => <circle key={`c${i}`} cx={c.x} cy={c.y} r={c.r} fill="#d5d9dc" stroke="#8d969c" strokeWidth={0.6} />)}
      {lay.windows.map((w, i) => {
        const p = spec.photos?.[i];
        return (
          <g key={i}>
            <g clipPath={`url(#${id}-w${i})`}>
              <rect x={w.x} y={w.y} width={w.w} height={w.h} fill="#dfe8ec" />
              {p ? <image href={src(p.id)} x={w.x - (p.x / p.w) * w.w} y={w.y - (p.y / p.h) * w.h} width={w.w / p.w} height={w.h / p.h} preserveAspectRatio="none" />
                : sample ? <image href={sample} x={w.x} y={w.y} width={w.w} height={w.h} preserveAspectRatio="xMidYMid slice" />
                  : <text x={w.x + w.w / 2} y={w.y + w.h / 2} fontSize={Math.min(w.w, w.h) * 0.1} fill="#4B6370" textAnchor="middle" dominantBaseline="central">{lay.n > 1 ? `Photo ${i + 1}` : 'Your photo'}</text>}
            </g>
            <path d={shapePath(spec.window, w.x, w.y, w.w, w.h)} fill="none" stroke="rgba(0,0,0,0.35)" strokeWidth={0.8} />
          </g>
        );
      })}
    </svg>
  );
}
