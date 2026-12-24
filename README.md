# Tienda de gorras streetwear — versión GitHub Pages (Vite + React + Supabase)

Sitio **100 % estático** que se publica en GitHub Pages; todo el backend está en Supabase. Código escrito, **no probado en un entorno real**
(sin red al generarlo): pasa el *checklist* de DEPLOY.md antes de vender y ajusta lo que el primer `npm run build` marque.

> Existe también `gorras-store/` (versión Next.js para Vercel). Esta carpeta (`gorras-pages/`) es la que corre en GitHub.

## Cómo reemplaza al servidor
| Antes (Next.js) | Ahora (sin servidor) |
|---|---|
| Rutas `/api`, server actions | Funciones SQL `price_cart`, `place_order`, `get_order_public`, `cancel_order_public` (validan todo en la base) |
| Service role en el servidor | **Nunca en el navegador.** Solo en Edge Functions (secreto de Supabase) |
| Middleware / `requireAdmin` | RLS + `is_admin()` en cada tabla y función; la UI solo oculta pantallas |
| Webhook y token de Mercado Pago | Edge Functions `mp-create-preference` / `mp-webhook` |
| Subida de comprobantes | Edge Function `upload-receipt` (bucket privado) |
| Subida de fotos admin | Storage directo con política `is_admin()` + límites de tipo/tamaño en el bucket |
| Cron de Vercel | `pg_cron` en Supabase |

## Estructura
```
src/pages/            tienda pública · src/pages/admin/ panel (ruta #/admin)
src/lib/              supabase, auth, cart, settings, orders, catalog
supabase/migrations/  001…006 (SQL)    supabase/functions/  Edge Functions (Deno)
.github/workflows/    deploy.yml (Pages) · deploy-functions.yml (opcional)
```

## Seguridad (qué protege qué)
- La `anon key` es pública; **la seguridad son las políticas RLS** (clientes: solo lo suyo; admin: `is_admin()`). Un cliente que fuerce `#/admin` no obtiene datos.
- Roles: todo registro nace `customer`; trigger impide autopromoverse; el primer admin se asigna por SQL.
- Precios, stock, cupones y envío: siempre calculados en SQL; el navegador solo muestra.
- Pagos: solo el webhook verificado (firma + consulta a MP + monto igual) marca pagado. Transferencias: revisión manual con URL firmada de 10 min.
- Pedidos duplicados: `idempotency_key`. Sin secretos en el repositorio.

## Limitaciones honestas
- URLs con `#` y sin SEO por página (el contenido se pinta con JavaScript).
- `place_order` es público (necesario para comprar como invitado): tiene límites básicos por teléfono/usuario y global por hora, pero no CAPTCHA.
- Filtros del catálogo y gráficas se calculan en el navegador: bien para cientos de productos / miles de pedidos.
- Carrito en `localStorage`. Envío: tarifa única + gratis desde un monto + estados atendidos.
- Los datos bancarios de Ajustes son públicos (se muestran al comprador). Correos transaccionales: solo los de Supabase Auth.
- GitHub Pages gratis requiere repositorio público.

Guías: **DEPLOY.md** · **ADMIN.md** · **MERCADOPAGO.md**
