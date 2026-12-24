import { useSettings } from '@/lib/settings';
import { useAsync, useRun } from '@/lib/hooks';
import { chk, HEX, num, s, sniffImage } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { Card, Field, Flash, H1, Loading } from '@/components/ui';

const url = (v: string) => { if (!v) return ''; try { const u = new URL(v); return u.protocol === 'https:' ? u.toString() : null; } catch { return null; } };
async function upload(fd: FormData, field: string, prefix: string): Promise<string | null> {
  const f = fd.get(field);
  if (!(f instanceof File) || f.size === 0) return null;
  if (f.size > 3 * 1024 * 1024) throw new Error('Las imágenes deben pesar máximo 3 MB.');
  const k = await sniffImage(f); if (!k) throw new Error('Imagen inválida: usa JPG, PNG o WEBP.');
  const path = `${prefix}-${crypto.randomUUID()}.${k.ext}`;
  const { error } = await supabase.storage.from('branding').upload(path, f, { contentType: k.mime }); if (error) throw new Error('No se pudo subir la imagen.');
  return path;
}

export default function AdminSettings() {
  const { s: st, reload: reloadStore } = useSettings();
  const { data: pol, error, reload } = useAsync(async () => {
    const { data } = await supabase.from('store_settings').select('key,value').in('key', ['policy_privacy', 'policy_shipping']);
    return Object.fromEntries((data ?? []).map((r: { key: string; value: unknown }) => [r.key, typeof r.value === 'string' ? r.value : ''])) as Record<string, string>;
  }, []);
  const { msg, run, busy } = useRun(() => { reload(); reloadStore(); });
  if (!pol) return <Loading error={error} />;

  const save = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run(async () => {
    const name = s(fd, 'store_name'); if (name.length < 2 || name.length > 80) throw new Error('El nombre de la tienda debe tener entre 2 y 80 caracteres.');
    const wa = s(fd, 'whatsapp_number').replace(/\D/g, ''); if (wa && (wa.length < 8 || wa.length > 15)) throw new Error('WhatsApp: número con lada de país, solo dígitos (ej. 5215512345678).');
    const email = s(fd, 'contact_email'); if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Correo de contacto inválido.');
    const theme = { background: s(fd, 'c_bg'), card: s(fd, 'c_card'), primary: s(fd, 'c_primary'), text: s(fd, 'c_text') }; if (!Object.values(theme).every((c) => HEX.test(c))) throw new Error('Los colores deben tener formato #RRGGBB.');
    const socials = { instagram: url(s(fd, 'instagram')), facebook: url(s(fd, 'facebook')), tiktok: url(s(fd, 'tiktok')) }; if (Object.values(socials).includes(null)) throw new Error('Las redes sociales deben ser enlaces https:// completos.');
    const flat = num(fd, 'shipping_flat_rate') ?? 0, free = num(fd, 'free_shipping_min'); if (Number.isNaN(flat) || flat < 0 || (free !== null && (Number.isNaN(free) || free < 0))) throw new Error('Tarifas de envío inválidas.');
    const [logo, fav, heroImg] = await Promise.all([upload(fd, 'logo', 'logo'), upload(fd, 'favicon', 'favicon'), upload(fd, 'hero_image', 'hero')]);
    const benefits = s(fd, 'benefits').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 8).map((l) => { const [t, ...r] = l.split('|'); return { title: t.trim().slice(0, 60), text: r.join('|').trim().slice(0, 140) }; });
    const zones = s(fd, 'shipping_zones').split(/[\n,]/).map((z) => z.trim()).filter(Boolean).slice(0, 60);
    const rows: [string, unknown][] = [['store_name', name], ['whatsapp_number', wa], ['contact_email', email], ['store_info', s(fd, 'store_info').slice(0, 500)], ['announcement', s(fd, 'announcement').slice(0, 160)], ['theme', theme], ['socials', socials], ['benefits', benefits],
      ['hero', { title: s(fd, 'hero_title').slice(0, 100), subtitle: s(fd, 'hero_subtitle').slice(0, 220), cta_label: s(fd, 'hero_cta').slice(0, 40), image: heroImg ?? st.hero.image }], ['logo_url', logo ?? st.logo_url], ['favicon_url', fav ?? st.favicon_url],
      ['bank_transfer_instructions', s(fd, 'bank_transfer_instructions').slice(0, 1000)], ['shipping_flat_rate', flat], ['free_shipping_min', free], ['shipping_zones', zones], ['payment_methods', { mercadopago: chk(fd, 'pm_mp'), bank_transfer: chk(fd, 'pm_bank') }],
      ['policy_privacy', s(fd, 'policy_privacy').slice(0, 10000)], ['policy_shipping', s(fd, 'policy_shipping').slice(0, 10000)]];
    const { error: er } = await supabase.from('store_settings').upsert(rows.map(([key, value]) => ({ key, value, is_public: true, updated_at: new Date().toISOString() })), { onConflict: 'key' }); // RLS: solo admin
    if (er) throw er; }, 'Ajustes guardados. Ya se reflejan en la tienda.'); };

  const inp = (name: string, def: string | number | null | undefined, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => <input name={name} defaultValue={def ?? ''} className="input" {...extra} />;
  return (
    <form onSubmit={save} className="max-w-4xl space-y-6"><H1>Ajustes de la tienda</H1><Flash m={msg} />
      <Card title="Identidad"><div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre comercial *">{inp('store_name', st.store_name, { required: true, maxLength: 80 })}</Field><Field label="Correo de contacto">{inp('contact_email', st.contact_email, { type: 'email' })}</Field>
        <Field label="WhatsApp (con lada de país, solo dígitos)">{inp('whatsapp_number', st.whatsapp_number, { inputMode: 'numeric', placeholder: '5215512345678' })}</Field><Field label="Barra de anuncio (opcional)">{inp('announcement', st.announcement, { maxLength: 160 })}</Field>
        <Field label="Información de la tienda (pie de página)" full><textarea name="store_info" defaultValue={st.store_info} rows={3} maxLength={500} className="input" /></Field>
        <Field label="Logotipo (JPG/PNG/WEBP)"><input type="file" name="logo" accept="image/jpeg,image/png,image/webp" className="input" /></Field><Field label="Favicon (PNG recomendado)"><input type="file" name="favicon" accept="image/jpeg,image/png,image/webp" className="input" /></Field></div></Card>
      <Card title="Colores"><div className="grid grid-cols-2 gap-4 sm:grid-cols-4">{([['c_bg', 'Fondo (beige)', st.theme.background], ['c_card', 'Tarjetas (blanco)', st.theme.card], ['c_primary', 'Botones (café)', st.theme.primary], ['c_text', 'Texto (café oscuro)', st.theme.text]] as const).map(([k, t, v]) => <Field key={k} label={t}><input type="color" name={k} defaultValue={v} className="h-10 w-full cursor-pointer rounded-lg border border-ink/20" /></Field>)}</div></Card>
      <Card title="Página principal"><div className="grid gap-4 sm:grid-cols-2">
        <Field label="Título del banner">{inp('hero_title', st.hero.title, { maxLength: 100 })}</Field><Field label="Texto del botón">{inp('hero_cta', st.hero.cta_label, { maxLength: 40 })}</Field>
        <Field label="Texto de bienvenida / subtítulo" full>{inp('hero_subtitle', st.hero.subtitle, { maxLength: 220 })}</Field><Field label="Imagen del banner"><input type="file" name="hero_image" accept="image/jpeg,image/png,image/webp" className="input" /></Field>
        <Field label="Beneficios de compra (uno por línea: Título | Texto)" full><textarea name="benefits" rows={4} defaultValue={st.benefits.map((x) => `${x.title} | ${x.text}`).join('\n')} className="input" /></Field></div></Card>
      <Card title="Redes sociales (enlaces https://)"><div className="grid gap-4 sm:grid-cols-3"><Field label="Instagram">{inp('instagram', st.socials.instagram)}</Field><Field label="Facebook">{inp('facebook', st.socials.facebook)}</Field><Field label="TikTok">{inp('tiktok', st.socials.tiktok)}</Field></div></Card>
      <Card title="Pagos">
        <p className="mb-3 text-xs text-ink/60">Mercado Pago solo funciona si desplegaste las Edge Functions y definiste sus secretos en Supabase (ver MERCADOPAGO.md). Actívalo después de probarlo.</p>
        <div className="space-y-2 text-sm"><label className="flex items-center gap-2"><input type="checkbox" name="pm_mp" defaultChecked={st.payment_methods.mercadopago} /> Mercado Pago (tarjeta y métodos de tu cuenta)</label><label className="flex items-center gap-2"><input type="checkbox" name="pm_bank" defaultChecked={st.payment_methods.bank_transfer} /> Transferencia bancaria</label></div>
        <Field label="Datos bancarios e instrucciones (se muestran al comprador; son públicos)"><textarea name="bank_transfer_instructions" rows={4} defaultValue={st.bank_transfer_instructions} maxLength={1000} className="input mt-2" /></Field></Card>
      <Card title="Envíos"><div className="grid gap-4 sm:grid-cols-2"><Field label="Tarifa de envío (tarifa única)">{inp('shipping_flat_rate', st.shipping_flat_rate, { type: 'number', step: '0.01', min: 0 })}</Field><Field label="Envío gratis desde (vacío = nunca)">{inp('free_shipping_min', st.free_shipping_min, { type: 'number', step: '0.01', min: 0 })}</Field>
        <Field label="Zonas de cobertura: estados atendidos, uno por línea (vacío = todo el país)" full><textarea name="shipping_zones" rows={3} defaultValue={st.shipping_zones.join('\n')} className="input" /></Field></div></Card>
      <Card title="Políticas"><div className="grid gap-4"><Field label="Aviso de privacidad"><textarea name="policy_privacy" rows={5} defaultValue={pol.policy_privacy} className="input" placeholder="Redáctalo con asesoría legal." /></Field><Field label="Envíos y devoluciones"><textarea name="policy_shipping" rows={5} defaultValue={pol.policy_shipping} className="input" /></Field></div></Card>
      <button disabled={busy} className="btn-primary w-full sm:w-auto">{busy ? 'Guardando…' : 'Guardar ajustes'}</button>
    </form>
  );
}
