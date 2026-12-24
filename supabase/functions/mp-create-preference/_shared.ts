// Utilidades compartidas por las Edge Functions (Deno).
export const SITE_ORIGIN = Deno.env.get('SITE_ORIGIN') ?? '*'; // p.ej. https://usuario.github.io
export const cors = {
  'Access-Control-Allow-Origin': SITE_ORIGIN,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin',
};
export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
