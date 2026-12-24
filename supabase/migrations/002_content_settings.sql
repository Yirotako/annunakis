-- Contenido editable de la home (valores iniciales NEUTROS; se editan desde el admin).
insert into store_settings (key, value, is_public) values
  ('hero',        '{"title":"Gorras con actitud","subtitle":"Streetwear, urbanas y deportivas.","image":"","cta_label":"Explorar catálogo"}', true),
  ('announcement','""', true),
  ('store_info',  '""', true),
  ('logo_url',    '""', true),
  ('favicon_url', '""', true),
  ('socials',     '{"instagram":"","facebook":"","tiktok":""}', true),
  ('benefits',    '[{"title":"Envíos a todo el país","text":"Consulta tarifas y cobertura."},{"title":"Pago seguro","text":"Tarjeta, Mercado Pago o transferencia."},{"title":"Compra por WhatsApp","text":"Te atendemos directamente."},{"title":"Stock real","text":"Solo mostramos lo disponible."}]', true)
on conflict (key) do nothing;
