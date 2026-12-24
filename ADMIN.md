# Guía de acceso y uso del administrador

## Crear la primera cuenta admin
1. En la tienda, regístrate en `/registro` con TU correo y confirma el correo.
2. Supabase → SQL Editor → ejecuta (con tu correo):
   ```sql
   update profiles set role = 'admin' where email = 'tu@correo.com';
   ```
3. Entra a `/cuenta` → aparece el botón **Panel admin** (`/admin`).
Para más administradores, repite con sus correos. Para quitar acceso: `set role = 'customer'`.
No existe forma de volverse admin desde la tienda ni desde el navegador.

## Primer arranque (orden recomendado)
1. **Ajustes**: nombre comercial, WhatsApp, correo, colores, logotipo, banner, redes, datos bancarios, envíos y políticas.
2. **Categorías** → **Productos**: crea el producto, luego variantes (colores) y fotos; marca “Publicado”.
3. **Inventario**: registra entradas de mercancía (el stock inicial al crear la variante ya genera una entrada).
4. **Cupones** si los necesitas.

## Operación diaria
- **Pedidos**: abre el pedido, revisa comprador y dirección. Transferencia: mira el comprobante y marca el pago como *Pagado* (confirma y descuenta stock). Luego *Preparando → Enviado* (con número de guía) → *Entregado*. *Cancelado* libera/devuelve piezas.
- **Pedidos de WhatsApp**: llegan con “Cliente WhatsApp (por confirmar)”. Contacta al cliente, y al acordar, marca pago/confirma. Si no hay stock al confirmar, el sistema lo impide.
- **Alertas**: Inventario → “Pocas existencias” y “Agotados”.
- **Opiniones**: se publican solo al aprobarlas.
- **Clientes**: solo contacto e historial (nunca contraseñas).

## Notas
- Pedidos web sin pagar se cancelan solos (transferencia 72 h, Mercado Pago 24 h) con un trabajo programado de Supabase (pg_cron) cada hora y liberan el stock.
- Datos marcados **PRUEBA** son de ejemplo; elimínalos antes de vender: `delete from products where is_test;`
