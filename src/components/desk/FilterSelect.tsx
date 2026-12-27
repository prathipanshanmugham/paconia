'use client';

/** A dropdown that applies its filter as soon as something is chosen. */
export default function FilterSelect({ name, value, options, label, className = '' }: { name: string; value: string; options: (readonly [string, string])[]; label: string; className?: string }) {
  return <select name={name} defaultValue={value} key={value} aria-label={label} className={`input font-semibold ${className}`} onChange={(e) => e.currentTarget.form?.requestSubmit()}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>;
}
