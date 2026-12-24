# Mercado Pago en la versión GitHub Pages

> Escrito pero **no probado contra tu cuenta**. Pruébalo en modo prueba antes de cobrar.

En GitHub Pages no hay servidor, así que Mercado Pago corre en **Supabase Edge Functions**:
- `mp-create-preference`: crea el pago. El monto sale del pedido guardado en la base (no del navegador).
- `mp-webhook`: recibe la notificación, valida la firma HMAC, **consulta el pago a la API de Mercado Pago**, compara el monto con el total y llama a `apply_payment_result` (idempotente).
Volver de Mercado Pago nunca marca pagado.

## Pasos
1. https://www.mercadopago.com.mx/developers → Tus integraciones → crear aplicación (Checkout Pro). Copia el **Access Token** (de prueba al inicio).
2. Webhooks de tu aplicación → URL: `https://TU_REF.supabase.co/functions/v1/mp-webhook` → evento **Pagos** → copia la **clave secreta**.
3. Carga los secretos EN SUPABASE (no en GitHub):
   ```bash
   supabase secrets set MERCADOPAGO_ACCESS_TOKEN=APP_USR-... MERCADOPAGO_WEBHOOK_SECRET=... \
     SITE_URL=https://TU_USUARIO.github.io/NOMBRE_DEL_REPO/ SITE_ORIGIN=https://TU_USUARIO.github.io CURRENCY=MXN
   ```
4. Despliega las funciones (ver DEPLOY.md §3). `mp-webhook` debe ir con `--no-verify-jwt`.
5. Admin → Ajustes → Pagos → activa **Mercado Pago**.

## Prueba
Usa usuarios y tarjetas de prueba de Mercado Pago. Un pago aprobado debe pasar el pedido a *Pagado/Confirmado* y descontar stock SOLO cuando llegue el webhook (botón “Actualizar estado” en la confirmación). Un pago rechazado no debe confirmar nada. Revisa Supabase → Edge Functions → Logs.

## Acción manual
Pago aprobado sobre un pedido ya cancelado por vencimiento (queda en logs como `paid_on_cancelled`): reembolsa en Mercado Pago o crea un pedido nuevo. Los reembolsos se hacen en el panel de Mercado Pago.
