import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { storageUrl, supabase } from './supabase';
import type { Settings } from './types';

export const DEFAULTS: Settings = {
  store_name: 'Mi Tienda de Gorras', whatsapp_number: '', contact_email: '', store_info: '', announcement: '', logo_url: '', favicon_url: '',
  bank_transfer_instructions: '', shipping_flat_rate: 0, free_shipping_min: null, payment_methods: { mercadopago: false, bank_transfer: true }, shipping_zones: [],
  theme: { background: '#F5F0E6', card: '#FFFFFF', primary: '#7B5233', text: '#3B2314' },
  hero: { title: 'Gorras con actitud', subtitle: 'Streetwear, urbanas y deportivas.', image: '', cta_label: 'Explorar catálogo' },
  benefits: [], socials: {},
};
const HEXRE = /^#[0-9a-fA-F]{6}$/;
const hex = (v: string, f: string) => (HEXRE.test(v) ? v : f);

const Ctx = createContext<{ s: Settings; ready: boolean; reload: () => void }>({ s: DEFAULTS, ready: false, reload: () => {} });
export const useSettings = () => useContext(Ctx);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [s, setS] = useState<Settings>(DEFAULTS);
  const [ready, setReady] = useState(false);
  const load = useCallback(async () => {
    try {
      const { data } = await supabase.from('store_settings').select('key,value');
      const m = Object.fromEntries((data ?? []).map((r: { key: string; value: unknown }) => [r.key, r.value]));
      setS({ ...DEFAULTS, ...m, theme: { ...DEFAULTS.theme, ...(m.theme as object) }, hero: { ...DEFAULTS.hero, ...(m.hero as object) },
        payment_methods: { ...DEFAULTS.payment_methods, ...(m.payment_methods as object) } } as Settings);
    } catch { /* usa valores por defecto */ }
    setReady(true);
  }, []);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const r = document.documentElement.style;
    r.setProperty('--c-bg', hex(s.theme.background, DEFAULTS.theme.background)); r.setProperty('--c-card', hex(s.theme.card, DEFAULTS.theme.card));
    r.setProperty('--c-primary', hex(s.theme.primary, DEFAULTS.theme.primary)); r.setProperty('--c-text', hex(s.theme.text, DEFAULTS.theme.text));
    document.title = s.store_name;
    const icon = storageUrl(s.favicon_url, 'branding');
    if (icon) { let l = document.querySelector<HTMLLinkElement>('link[rel="icon"]'); if (!l) { l = document.createElement('link'); l.rel = 'icon'; document.head.appendChild(l); } l.href = icon; }
  }, [s]);

  return <Ctx.Provider value={{ s, ready, reload: load }}>{children}</Ctx.Provider>;
}

export const waLink = (number: string, text: string) => { const d = number.replace(/\D/g, ''); return d ? `https://wa.me/${d}?text=${encodeURIComponent(text)}` : null; };
