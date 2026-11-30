# LuxeKiosko Pro Enterprise

Copia de trabajo aislada del prototipo de POS. La rama `main` del repositorio original no se reemplaza con esta preparación.

## Requisitos

- Node.js 20 o superior y npm.
- Navegador moderno.

## Ejecutar en desarrollo

```sh
npm install
npm run dev
```

Vite muestra la URL local en la terminal.

## Verificar pruebas y crear el build

```sh
npm run typecheck
npm test -- --run
npm run build
npm run preview
```

El resultado estático se genera en `dist/`.

## Estado de esta copia

La rama recupera la fuente original, quita el consultor Gemini solicitado y agrega una compilación de Vite verificada en GitHub Actions. El panel ya no muestra porcentajes inventados; las pantallas usan formato argentino. Las ventas netas del panel descuentan anulaciones y devoluciones en la fecha en que se registran, conservando el día de la venta original. Compras y proveedores permiten registrar recepciones que actualizan stock, costo actual, compra e historial de movimientos dentro de una transacción.

## Cuentas corrientes de proveedores

Cada compra recibida genera saldo pendiente; desde Deudas a proveedores se pueden registrar pagos parciales o totales con medio y referencia, y queda el historial. Efectivo requiere turno abierto y reduce el efectivo esperado en la caja; transferencia, tarjeta u otro medio solo quedan asentados, sin ejecutar pagos bancarios. Al migrar copias anteriores se muestran las compras existentes como pendientes porque no había un registro de pagos. Confirmá los saldos iniciales con comprobantes antes de usarlo como cuenta corriente.

## Devoluciones parciales

En Inventario se consulta el historial de movimientos de stock, filtrable por tipo, texto y período inclusivo, con resumen de unidades que entraron/salieron; el resultado filtrado se exporta a CSV. Muestra los deltas registrados; no reconstruye saldos históricos de antes de habilitar la auditoría.

Desde el historial se pueden devolver productos/cantidades restantes de una venta, con motivo obligatorio. Se puede marcar si el artículo vuelve físicamente al inventario; solo entonces se repone stock. Se guarda un registro separado y se impide devolver más unidades que las vendidas o anular una venta que ya tuvo devolución parcial. El efectivo se reintegra contra un turno abierto y se valida el saldo esperado. Para tarjeta/transferencia, el POS solo deja pendiente el reintegro externo: no contacta banco ni procesador. En una venta anulada por completo no se permite luego registrar devolución parcial.

## Caja y arqueos

Cada caja permite abrir un turno con fondo inicial contado, registrar ingresos/egresos con motivo y cerrar con un conteo físico. El sistema conserva esperado, contado y diferencia; no oculta ni corrige diferencias. El egreso no puede superar el efectivo esperado. Las ventas en efectivo requieren un turno abierto; anulaciones en efectivo también quedan como egreso del turno activo. Son datos locales y no hay usuario/permisos ni operación multi-equipo.

## Persistencia local, cobro y copias

Productos, ventas, cajas, movimientos, devoluciones, compras, pagos a proveedores y proveedores se guardan en IndexedDB, con migración automática de los datos existentes en `localStorage`. Al confirmar una venta se vuelve a validar el stock y se registran venta, descuento de stock y movimiento de efectivo en una única transacción; si falla la validación, no se aplica ninguno de esos cambios. El escáner puede enviar el código seguido de Enter para agregar el artículo exacto. En pagos en efectivo se ingresa lo recibido y se calcula el vuelto. Los pagos con tarjeta o transferencia no se suman al acumulado de efectivo de la caja.

Desde el Panel se puede descargar una copia JSON y restaurarla; restaurar reemplaza los datos actuales y pide confirmación. El almacenamiento y los respaldos no están cifrados y son locales a este perfil/dispositivo; protegé los archivos de copia.

El historial permite anular una venta completa con motivo y confirmación: conserva la venta original, registra la anulación y cada movimiento de stock, repone productos y revierte el importe en efectivo si corresponde. No permite anularla dos veces. Inventario permite ajustes positivos o negativos con motivo; no acepta stock negativo y deja cada cambio en movimientos. El stock deja de editarse silenciosamente desde el formulario del producto. Los productos con movimientos no se borran para no romper trazabilidad. El efectivo acumulado se recalcula al migrar usando solo ventas en efectivo, porque el código anterior mezclaba todos los medios de pago.

Las pruebas cubren migración, precio actual, venta transaccional, falta de stock/efectivo, vuelto, tarjeta, anulación única, devoluciones parciales en efectivo y pago no efectivo, límites de unidades, reposición opcional, cálculo de ventas netas por fecha, filtro por período, resumen y exportación CSV de movimientos, ajustes, recepción de compra, proveedor, pagos parciales/total de proveedores, rechazo de sobrepago, pago en efectivo desde caja, apertura duplicada, egreso excesivo, cierre con diferencia y respaldo/restauración. Las compras y los pagos a proveedores quedan asentados localmente, pero la cuenta corriente histórica debe conciliarse con comprobantes. Aún faltan pagos combinados si se requieren, prueba con escáner/impresora físicos, usuarios y permisos, sincronización multi-caja y ARCA. El arqueo es local y depende del conteo manual del operador; no hay controles de identidad ni doble autorización. No usar todavía para ventas reales.

A pedido de la usuaria, se eliminó de esta copia la función de consultor IA, el menú asociado y el código de conexión a Gemini. El POS no necesita Gemini para vender ni administrar el inventario.

Tailwind, sus animaciones y los estilos se empaquetan con el build, sin descargar CSS desde un CDN al abrir la app. La interfaz también tiene entradas suaves al cambiar de pantalla, aparición escalonada de indicadores, elevación ligera de tarjetas y respuesta de botones/filas; se respetan las preferencias del sistema para reducir movimiento. Se usa una pila de fuentes del sistema en lugar de Google Fonts para no depender de red para la tipografía. Esto elimina esas dependencias externas de presentación, pero la app aún requiere que el navegador pueda cargar la propia aplicación y no constituye una validación de operación offline completa.

No se declara licencia de redistribución en el repositorio original. Este archivo no concede derechos adicionales sobre el código. Si se va a distribuir la copia, primero hay que definir la licencia y conservar avisos de terceros.
