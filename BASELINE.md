# Revisión inicial (etapa 0)

## Fuente recuperada

El archivo `app.py` de la publicación original es un ZIP convencional con contenido React/TypeScript, no código Python ni un ZIP cifrado. Esta copia contiene los archivos extraídos del paquete original y una configuración básica de Vite.

## Funcionalidad observada en código

- El código extraído originalmente incluía Panel, POS, inventario, historial de ventas y consultor IA; el consultor se quitó por pedido en esta rama.
- El POS original armaba carritos por terminal simulada y registraba métodos de pago; en esta rama los datos persistentes ahora viven en IndexedDB local y las ventas usan una transacción para venta, stock y caja.
- Antes de la etapa de persistencia, productos, ventas y cajas se guardaban en `localStorage`; esos valores se migran una vez al abrir la nueva versión.
- La impresión utiliza el diálogo `window.print()` del navegador.
- A pedido de la usuaria, la copia de trabajo ya no incluye el Consultor IA ni código de conexión a Gemini; esa función era opcional y no es necesaria para la caja.

## Etapa de persistencia agregada en esta rama

- IndexedDB local, con migración automática inicial desde los tres valores `localStorage` antiguos.
- La venta valida caja, productos y stock actuales; venta, stock, efectivo y movimientos quedan en una transacción IndexedDB. El precio usado al cobrar se vuelve a leer de la base, no del carrito.
- El lector USB agrega un producto por código exacto cuando envía Enter. También se añadió ZXing Browser para abrir una vista previa de cámara, leer códigos 1D/2D y buscar el valor exacto en Inventario. El uso requiere permiso, HTTPS y navegador/cámara compatibles; pendiente prueba física en dispositivo real. Se puede cobrar con efectivo, tarjeta, transferencia o una combinación; los importes deben cuadrar exactamente. Se guarda el desglose, el vuelto se calcula sobre efectivo recibido y solo la parte en efectivo incrementa el saldo de caja. Los pagos electrónicos se registran pero no se verifican con el banco/procesador.
- La anulación total exige motivo, conserva la venta original, registra auditoría, repone stock y revierte en caja solo el importe cobrado en efectivo; si había importe electrónico queda marcado como reintegro externo pendiente. Una segunda anulación se rechaza. Productos con movimientos no se borran para preservar historial.
- Los ajustes de inventario exigen cantidad entera y motivo, se aplican atómicamente con registro, y se rechaza cualquier stock negativo. El formulario de edición no cambia stock sin dejar movimiento.
- La migración recalcula el efectivo acumulado desde ventas históricas en efectivo; se excluyen tarjetas y transferencias que antes también se sumaban.
- Se agregaron proveedores y compras recibidas. Cada recepción crea un saldo pendiente por compra; pagos parciales/totales quedan en libro, se rechaza sobrepago y los pagos cash consumen el efectivo de un turno abierto. Medios no cash quedan anotados, no se ejecutan. Backups antiguos migran pagos como vacíos; las compras antiguas se consideran pendientes y requieren conciliación con comprobantes antes de confiar en el saldo.
- Cada caja tiene turnos de apertura/cierre, fondo inicial contado, ingresos/egresos con motivo y arqueo esperado/contado/diferencia. Ventas en efectivo y devoluciones se asientan en el libro de caja y requieren un turno abierto. Sin usuarios ni permisos, el sistema no valida quién operó ni supervisa el conteo.
- El Panel y el gráfico semanal calculan ventas netas descontando anulaciones y devoluciones en la fecha de registración, no sobreescriben la fecha de venta original.
- Inventario muestra el historial filtrable por texto/tipo/fecha, resumen de cantidades entrantes/salientes y exportación CSV; no calcula saldos históricos anteriores al registro de movimientos.
- Se registran devoluciones parciales por producto/unidades y motivo. Reponer stock es una elección explícita; límites acumulados impiden superar la cantidad vendida y las ventas devueltas no se pueden anular completas. Para pagos divididos, cada devolución se asigna proporcionalmente a los medios originales: la parte en efectivo se registra contra caja y la electrónica queda pendiente para reintegrarla fuera del POS. Las devoluciones parciales también se incluyen en backups y migran como vacías en respaldos anteriores.
- Botones de exportar/restaurar copia JSON desde el Panel; restauración valida formato y contiene movimientos/anulaciones para preservar la auditoría.
- Los backups JSON ahora usan formato versión 7 y siguen aceptando/restaurando respaldos anteriores; incluyen el desglose de medios de pago. CI ejecuta comprobación TypeScript, pruebas de persistencia y build. Las pruebas cubren cobro dividido, cambio, caja, devolución proporcional, anulación y restauración.

## Mejora aislada posterior: importación de productos CSV

- En Inventario se agregó descarga de plantilla CSV e importador aditivo con vista previa previa a guardar.
- Acepta separadores coma, punto y coma o tabulación; encabezados comunes en español/inglés; interpreta coma decimal y puntos/commas de millares usuales.
- Nombre, precio y código/SKU son obligatorios. Costo, stock inicial y mínimo opcionales (0 por defecto); categoría opcional (“Sin categoría”). Rechaza precios/costos inválidos, cantidades negativas/fraccionarias, código vacío y duplicados dentro de la planilla.
- Antes de confirmar compara contra el inventario actual; si hay errores o códigos existentes no permite importar. La capa de datos vuelve a comprobar duplicados y ejecuta los nuevos productos y movimientos de stock inicial dentro de una transacción.
- Stock de apertura mayor que cero se refleja como movimiento de ajuste identificado “Alta inicial por importación CSV”; no sobrescribe ni actualiza productos existentes.
- Se añadieron pruebas de parser CSV y prueba de importación atómica/duplicados en IndexedDB.
- Esta mejora es código fuente agregado a la copia aislada; no se pudieron ejecutar typecheck/tests/build porque el entorno no tiene Node.js/npm. No hubo validación visual en navegador ni importación sobre datos reales.

## Límites y verificaciones pendientes


- IndexedDB solo persiste en el mismo perfil de navegador/dispositivo; no es sincronización entre cajas ni respaldo por sí sola.
- La base y el archivo JSON no están cifrados; las copias pueden incluir datos de ventas e inventario y deben guardarse en un lugar privado.
- No hay cuentas/roles, backend ni sincronización entre equipos. El turno y arqueo se registran localmente, pero falta comprobar el procedimiento en hardware y en la operación real del kiosco; impresoras térmicas no probadas.
- No se encontró integración de factura electrónica ARCA.
- Tailwind y animaciones se empaquetan en el build con fuente de sistema; hay entradas de pantalla, aparición escalonada de tarjetas e interacciones suaves, con respeto por prefers-reduced-motion. Falta prueba visual y de uso en kiosco real.
- No había manifiesto npm ni workflow de compilación. La compilación de esta rama se validará mediante GitHub Actions; el contenedor de trabajo no tiene Node.js/npm instalados.
- No se probó con escáner, impresora ni hardware real.
