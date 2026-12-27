'use client';
import Mockup3D from './Mockup3D';
import type { MockupSpec } from './mockup';

export default function RenderShot({ spec, view, photos }: { photos?: string[]; spec: Omit<MockupSpec, 'logo' | 'photos'>; view?: { azimuth?: number; elevation?: number } }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'transparent' }}>
      <Mockup3D {...spec} photoUrls={photos} view={view} preserve className="h-full w-full" onReady={() => setTimeout(() => { (window as unknown as { __ready: boolean }).__ready = true; }, 900)} />
    </div>
  );
}
