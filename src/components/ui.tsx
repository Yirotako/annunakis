import type { Msg } from '@/lib/hooks';

export function Flash({ m }: { m: Msg }) {
  if (!m || (!m.ok && !m.error)) return null;
  return <p role={m.error ? 'alert' : 'status'} className={`mb-4 rounded-lg p-3 text-sm ${m.error ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-900'}`}>{m.error ?? m.ok}</p>;
}
export const Th = ({ children, right }: { children?: React.ReactNode; right?: boolean }) => <th className={`p-3 text-xs font-semibold uppercase text-ink/60 ${right ? 'text-right' : ''}`}>{children}</th>;
export const Card = ({ title, children }: { title?: string; children: React.ReactNode }) => (
  <section className="rounded-2xl border border-ink/10 bg-card p-5">{title && <h2 className="mb-4 font-bold uppercase tracking-widest">{title}</h2>}{children}</section>
);
export const Stat = ({ label, value, hint }: { label: string; value: string | number; hint?: string }) => (
  <div className="rounded-2xl border border-ink/10 bg-card p-4"><p className="text-xs uppercase tracking-widest text-ink/50">{label}</p><p className="mt-1 text-2xl font-black">{value}</p>{hint && <p className="mt-1 text-xs text-ink/50">{hint}</p>}</div>
);
export const Field = ({ label, full, children }: { label: string; full?: boolean; children: React.ReactNode }) => (
  <label className={`block text-sm ${full ? 'sm:col-span-2' : ''}`}><span className="mb-1 block font-semibold">{label}</span>{children}</label>
);
export const H1 = ({ children }: { children: React.ReactNode }) => <h1 className="mb-4 text-3xl font-black uppercase tracking-tight">{children}</h1>;
export const Loading = ({ error }: { error?: string | null }) => <p className={`p-6 text-center text-sm ${error ? 'text-red-700' : 'text-ink/60'}`}>{error ?? 'Cargando…'}</p>;
