# Publicar en GitHub Pages (100 % estático) + Supabase

Arquitectura: **GitHub Pages** sirve el sitio (HTML/JS). **Supabase** es todo el backend: base de datos con reglas (RLS),
funciones SQL que validan precios/stock/cupones, Storage, Auth, Edge Functions (Mercado Pago y comprobantes) y pg_cron.
No hay servidor propio. Las claves privadas viven SOLO en Supabase.

> ⚠️ GitHub Pages gratis exige que el repositorio sea **público**. Es seguro si sigues esta guía: el repo no contiene secretos
> (la `anon key` es pública por diseño y la protegen las políticas RLS). Los repos privados requieren un plan de pago de GitHub.

## 1. Supabase
1. Crea un proyecto en supabase.com.
2. **SQL Editor**: ejecuta en orden `001`, `002`, `004`, `005`, `006` (carpeta `supabase/migrations`). `003` solo si quieres datos de prueba.
   - Si `006` avisa que pg_cron no está disponible: Database → Extensions → activa **pg_cron** y ejecuta de nuevo solo el último bloque `do $$ … $$`.
3. **Authentication → URL Configuration**:
   - Site URL: `https://TU_USUARIO.github.io/NOMBRE_DEL_REPO/`
   - Redirect URLs: esa misma URL (y `http://localhost:5173/` para desarrollo).
   - Authentication → Providers → Email: decide si exiges confirmar correo. Para producción configura SMTP propio.
4. **Project Settings → API**: copia `Project URL` y `anon public key` (NO uses la service_role aquí).
5. Verifica en Storage que existan los buckets `product-images`, `branding` (públicos) y `receipts` (privado).

## 2. GitHub
```bash
cd gorras-pages
git init && git add . && git commit -m "Tienda de gorras (GitHub Pages)"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/NOMBRE_DEL_REPO.git   # crea antes el repo (público)
git push -u origin main
```
Recomendado: ejecuta `npm install` antes del primer push para generar `package-lock.json` y súbelo.

En el repo → **Settings**:
1. **Pages** → Build and deployment → Source: **GitHub Actions**.
2. **Secrets and variables → Actions → pestaña Variables → New repository variable**:
   - `VITE_SUPABASE_URL` = tu Project URL
   - `VITE_SUPABASE_ANON_KEY` = tu anon key
   - `VITE_CURRENCY` = `MXN` (opcional)
3. Haz un push (o Actions → “Deploy a GitHub Pages” → Run workflow). Al terminar, el sitio queda en
   `https://TU_USUARIO.github.io/NOMBRE_DEL_REPO/`.

Las URLs llevan `#` (ej. `…/#/catalogo`): es lo que permite que Pages funcione sin servidor al recargar cualquier página.

## 3. Edge Functions (solo si usarás comprobantes de transferencia o Mercado Pago)
Con la CLI de Supabase instalada (`npm i -g supabase`) o desde GitHub Actions:
```bash
supabase login
supabase link --project-ref TU_REF
supabase secrets set SITE_URL=https://TU_USUARIO.github.io/NOMBRE_DEL_REPO/ SITE_ORIGIN=https://TU_USUARIO.github.io CURRENCY=MXN
supabase functions deploy upload-receipt
supabase functions deploy mp-create-preference
supabase functions deploy mp-webhook --no-verify-jwt
```
Alternativa sin instalar nada: en GitHub agrega los secretos `SUPABASE_ACCESS_TOKEN` y `SUPABASE_PROJECT_REF` y ejecuta el workflow **Deploy Edge Functions** (pestaña Actions).
Los secretos de Mercado Pago se cargan en Supabase (ver MERCADOPAGO.md), nunca en GitHub.

## 4. Primer admin y arranque
Sigue **ADMIN.md** (regístrate en el sitio y ejecuta un `update profiles set role='admin'…`).

## 5. Desarrollo local
```bash
cp .env.example .env.local   # llena URL y anon key
npm install
npm run dev                  # http://localhost:5173
npm run build                # typecheck + compilación
```

## 6. Lista de verificación antes de vender
- [ ] El workflow de Pages termina en verde y el sitio abre.
- [ ] Registro → correo → login → recuperar contraseña (probar el enlace del correo).
- [ ] Un cliente normal que abre `#/admin` es redirigido (y aunque lo forzara, la base le niega los datos).
- [ ] Pedido web por transferencia + comprobante; pedido por WhatsApp; cancelaciones liberan stock.
- [ ] Mercado Pago en modo prueba (webhook recibido y verificado).
- [ ] Ajustes completos (nombre, WhatsApp, datos bancarios, políticas). Borrar datos de prueba: `delete from products where is_test;`
