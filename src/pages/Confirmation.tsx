import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAsync } from '@/lib/hooks';
import { useSettings, waLink } from '@/lib/settings';
import { supabase } from '@/lib/supabase';

const PAY: Record<string, string> = { unpaid: 'Pendiente de pago', pending_review: 'Pago en revisión', paid: 'Pago confirmado', failed: 'Pago rechazado', refunded: 'Reembolsado' };

function ReceiptUpload({ n, t, onDone }: { n: string; t: string; onDone: () => void }) {
  const [st, setSt] = useState<{ ok?: boolean; text?: string; busy?: boolean }>({});
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget); fd.set('orderNumber', n); fd.set('token', t);
    setSt({ busy: true });
    const { error, data } = await supabase.functions.invoke('upload-receipt', { body: fd });
    if (error || !data?.ok) { let text = 'No se pudo enviar el comprobante.'; try { const b = await (error as { context?: Response })?.context?.json(); if (b?.error) text = b.error; } catch { /* ignore */ } setSt({ ok: false, text }); }
    else { setSt({ ok: true, text: 'Comprobante enviado. La tienda lo revisará y confirmará tu pago.' }); onDone(); }
  };
  return (
    <form onSubmit={submit} className="mt-4 space-y-3">
      <label className="block text-sm font-semibold">Sube tu comprobante (JPG, PNG, WEBP o PDF, máx. 4 MB)<input type="file" name="file" required accept="image/jpeg,image/png,image/webp,application/pdf" className="input mt-1" /></label>
      <button disabled={st.busy} className="btn-primary">{st.busy ? 'Enviando…' : 'Enviar comprobante'}</button>
      {st.text && <p role="status" className={`text-sm ${st.ok ? 'text-green-800' : 'text-red-700'}`}>{st.text}</p>}
    </form>
  );
}

export default function Confirmation() {
  const [sp] = useSearchParams(); const { s } = useSettings();
  const n = /^GR-\d{1,10}$/.test(sp.get('n') ?? '') ? sp.get('n')! : null;
  const t = /^[0-9a-f-]{36}$/i.test(sp.get('t') ?? '') ? sp.get('t')! : null;
  const { data: order, reload } = useAsync(async () => {
    if (!n || !t) return null;
    const { data } = await supabase.rpc('get_order_public', { p_number: n, p_token: t });
    return data as { payment_method: string | null; payment_status: string; status: string } | null;
  }, [n, t]);
  // Volver de Mercado Pago NO marca nada como pagado: el estado cambia solo cuando el webhook verificado lo confirma.
  const wa = n ? waLink(s.whatsapp_number, `Hola, tengo una duda sobre mi pedido ${n}.`) : null;
  const transfer = order?.payment_method === 'bank_transfer' && order.payment_status !== 'paid' && order.status !== 'cancelled';
  return (
    <div className="container-x max-w-2xl py-16">
      <h1 className="text-3xl font-black uppercase tracking-tight">{n ? '¡Pedido registrado!' : 'Pedido'}</h1>
      {n && <p className="mt-3 text-lg">Tu número de pedido es <b>{n}</b>. Guárdalo para cualquier aclaración.</p>}
      <div className="mt-6 rounded-2xl border border-ink/10 bg-card p-5 text-sm">
        <p className="font-bold">Estado: {order ? (order.status === 'cancelled' ? 'Cancelado' : PAY[order.payment_status]) : 'registrado'}</p>
        {order?.payment_method === 'mercadopago' && order.payment_status !== 'paid' && <p className="mt-1 text-ink/70">Si ya pagaste, esperamos la confirmación de Mercado Pago (puede tardar unos minutos). <button onClick={reload} className="underline">Actualizar estado</button></p>}
        {transfer && <>
          <h2 className="mt-4 font-bold">Datos para transferir</h2>
          <p className="mt-1 whitespace-pre-line">{s.bank_transfer_instructions || 'La tienda aún no ha configurado los datos bancarios. Contáctanos para recibirlos.'}</p>
          <p className="mt-3 text-ink/70">Usa <b>{n}</b> como referencia. Tu pedido no se marca como pagado hasta que la tienda revise tu comprobante.</p>
          {n && t && <ReceiptUpload n={n} t={t} onDone={reload} />}
        </>}
        {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-outline mt-4">Escribir por WhatsApp</a>}
      </div>
      <Link to="/catalogo" className="mt-6 inline-block text-sm underline">Seguir comprando</Link>
    </div>
  );
}
