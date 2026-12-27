'use client';
import { useState } from 'react';

export default function CopyLink({ url, label = 'Copy link', className = 'btn-secondary btn-sm' }: { url: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return <button type="button" className={className} onClick={async () => { try { await navigator.clipboard.writeText(url); } catch { window.prompt('Copy this link', url); return; } setDone(true); setTimeout(() => setDone(false), 1800); }}>{done ? 'Copied' : label}</button>;
}
