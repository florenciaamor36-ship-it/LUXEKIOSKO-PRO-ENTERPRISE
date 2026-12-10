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

### Hito de importación CSV (trabajo aislado)

Se incorporó al inventario una importación CSV de productos con vista previa, lectura de coma/punto y coma/tabulación, encabezados comunes en español e inglés y validación de campos, cantidades y códigos duplicados. La operación es de solo alta: no modifica productos existentes y cancela el lote completo si un código ya existe. Los campos opcionales ausentes usan costo/stock/mínimo 0 y categoría “Sin categoría”. Acepta punto decimal y coma decimal en valores numéricos; revisá una muestra antes de confirmar. Los errores deshabilitan la importación y se muestran antes de escribir. Se añadieron pruebas de parser y almacenamiento; están pendientes de ejecución con Node/npm, que no están instalados en el entorno actual.

La rama recupera la fuente original, quita el consultor Gemini solicitado y agrega una compilación de Vite verificada en GitHub Actions. El panel ya no muestra porcentajes inventados; las pantallas usan formato argentino. Las ventas netas del panel descuentan anulaciones y devoluciones en la fecha en que se registran, conservando el día de la venta original. Compras y proveedores permiten registrar recepciones que actualizan stock, costo actual, compra e historial de movimientos dentro de una transacción.

## Cuentas corrientes de proveedores

Cada compra recibida genera saldo pendiente; desde Deudas a proveedores se pueden registrar pagos parciales o totales con medio y referencia, y queda el historial. Efectivo requiere turno abierto y reduce el efectivo esperado en la caja; transferencia, tarjeta u otro medio solo quedan asentados, sin ejecutar pagos bancarios. Al migrar copias anteriores se muestran las compras existentes como pendientes porque no había un registro de pagos. Confirmá los saldos iniciales con comprobantes antes de usarlo como cuenta corriente.

## Devoluciones parciales

En Inventario se consulta el historial de movimientos de stock, filtrable por tipo, texto y período inclusivo, con resumen de unidades que entraron/salieron; el resultado filtrado se exporta a CSV. Muestra los deltas registrados; no reconstruye saldos históricos de antes de habilitar la auditoría.

Desde el historial se pueden devolver productos/cantidades restantes de una venta, con motivo obligatorio. Se puede marcar si el artículo vuelve físicamente al inventario; solo entonces se repone stock. Se guarda un registro separado y se impide devolver más unidades que las vendidas o anular una venta que ya tuvo devolución parcial. El efectivo se reintegra contra un turno abierto y se valida el saldo esperado. En ventas con pago dividido, los reintegros parciales se reparten proporcionalmente entre la parte en efectivo y los medios electrónicos; el efectivo se registra en caja y el importe electrónico queda pendiente para reintegrarlo fuera del POS. No se contacta al banco ni al procesador. En una venta anulada por completo no se permite luego registrar devolución parcial.

## Caja y arqueos

Cada caja permite abrir un turno con fondo inicial contado, registrar ingresos/egresos con motivo y cerrar con un conteo físico. El sistema conserva esperado, contado y diferencia; no oculta ni corrige diferencias. El egreso no puede superar el efectivo esperado. Las ventas en efectivo requieren un turno abierto; anulaciones en efectivo también quedan como egreso del turno activo. Al terminar una venta, la pantalla conserva seleccionada la misma caja para seguir atendiendo; se cambia con la flecha de volver a cajas. El POS muestra la lista detallada de productos a la izquierda y todos los controles de cobro en un panel a la derecha; en pantallas angostas se apilan. El botón cobra y registra la venta sin imprimir automáticamente; la impresión del comprobante es opcional. El ticket detalla artículo, unidades, precio unitario, subtotal, total, medios de pago, efectivo recibido y vuelto; es un comprobante interno, no fiscal. El diseño necesita validación visual en el dispositivo/kiosco real. Son datos locales y no hay usuario/permisos ni operación multi-equipo.

## Persistencia local, cobro y copias

Productos, ventas, cajas, movimientos, devoluciones, compras, pagos a proveedores y proveedores se guardan en IndexedDB, con migración automática de los datos existentes en `localStorage`. Al confirmar una venta se vuelve a validar el stock y se registran venta, descuento de stock y movimiento de efectivo en una única transacción; si falla la validación, no se aplica ninguno de esos cambios. El lector USB puede enviar el código seguido de Enter; también se agregó el botón Escanear, que abre la cámara del dispositivo con ZXing Browser y busca el código leído en Inventario. La cámara funciona solo con permiso del navegador, una conexión segura HTTPS y una cámara compatible; se detiene al cerrar el diálogo. Si no se encuentra el código en Inventario, se muestra para que puedas cargarlo. Esta integración requiere una prueba en el dispositivo/cámara reales, todavía pendiente. En pagos en efectivo se ingresa lo recibido y se calcula el vuelto. Se puede cobrar una venta combinando efectivo, tarjeta y transferencia: los importes deben sumar exactamente el total, el vuelto se calcula solo sobre el efectivo entregado y únicamente la parte en efectivo suma al cajón. Tarjeta y transferencia quedan registradas, pero el POS no confirma su acreditación ni ejecuta el cobro.

Desde el Panel se puede descargar una copia JSON y restaurarla; restaurar reemplaza los datos actuales y pide confirmación. El almacenamiento y los respaldos no están cifrados y son locales a este perfil/dispositivo; protegé los archivos de copia.

El historial permite anular una venta completa con motivo y confirmación: conserva la venta original, registra la anulación y cada movimiento de stock, repone productos y revierte en caja solo el importe de efectivo. Si hubo tarjeta o transferencia, deja indicado que el reintegro externo sigue pendiente. No permite anularla dos veces. Inventario permite ajustes positivos o negativos con motivo; no acepta stock negativo y deja cada cambio en movimientos. El stock deja de editarse silenciosamente desde el formulario del producto. Los productos con movimientos no se borran para no romper trazabilidad. El efectivo acumulado se recalcula al migrar usando solo ventas en efectivo, porque el código anterior mezclaba todos los medios de pago.

Las pruebas cubren migración, precio actual, venta transaccional, falta de stock/efectivo, vuelto, medios simples y pagos divididos, anulación única, devoluciones parciales en efectivo/no efectivo/mixtas, límites de unidades, reposición opcional, cálculo de ventas netas por fecha, filtro por período, resumen y exportación CSV de movimientos, ajustes, recepción de compra, proveedor, pagos parciales/total de proveedores, rechazo de sobrepago, pago en efectivo desde caja, apertura duplicada, egreso excesivo, cierre con diferencia y respaldo/restauración. Las compras y los pagos a proveedores quedan asentados localmente, pero la cuenta corriente histórica debe conciliarse con comprobantes. Aún faltan pruebas físicas con escáner/impresora, usuarios y permisos, sincronización multi-caja y definir/integrar ARCA si se necesita. El arqueo es local y depende del conteo manual del operador; no hay controles de identidad ni doble autorización. No usar todavía para ventas reales.

A pedido de la usuaria, se eliminó de esta copia la función de consultor IA, el menú asociado y el código de conexión a Gemini. El POS no necesita Gemini para vender ni administrar el inventario.

Tailwind, sus animaciones y los estilos se empaquetan con el build, sin descargar CSS desde un CDN al abrir la app. La interfaz también tiene entradas suaves al cambiar de pantalla, aparición escalonada de indicadores, elevación ligera de tarjetas y respuesta de botones/filas; se respetan las preferencias del sistema para reducir movimiento. Se usa una pila de fuentes del sistema en lugar de Google Fonts para no depender de red para la tipografía. Esto elimina esas dependencias externas de presentación, pero la app aún requiere que el navegador pueda cargar la propia aplicación y no constituye una validación de operación offline completa.

No se declara licencia de redistribución en el repositorio original. Este archivo no concede derechos adicionales sobre el código. Si se va a distribuir la copia, primero hay que definir la licencia y conservar avisos de terceros.
