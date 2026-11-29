# Revisión inicial (etapa 0)

## Fuente recuperada

El archivo `app.py` de la publicación original es un ZIP convencional con contenido React/TypeScript, no código Python ni un ZIP cifrado. Esta copia contiene los archivos extraídos del paquete original y una configuración básica de Vite.

## Funcionalidad observada en código

- Panel, POS, inventario, historial de ventas y consultor IA.
- El POS arma carritos por terminal simulada, calcula totales, registra métodos de pago y descuenta unidades del inventario en el estado del navegador.
- Productos, ventas y cajas se guardan en `localStorage`.
- La impresión utiliza el diálogo `window.print()` del navegador.
- A pedido de la usuaria, la copia de trabajo ya no incluye el Consultor IA ni código de conexión a Gemini; esa función era opcional y no es necesaria para la caja.

## Límites y verificaciones pendientes

- `localStorage` no comparte información entre dispositivos, no ofrece concurrencia y no reemplaza backups.
- No hay cuentas/roles, backend, migraciones, compras/proveedores, cierre real de caja ni conexión confirmada con impresoras térmicas.
- No se encontró integración de factura electrónica ARCA.
- La interfaz original depende de Tailwind y Google Fonts por CDN.
- No había manifiesto npm ni workflow de compilación. La compilación de esta rama se validará mediante GitHub Actions; el contenedor de trabajo no tiene Node.js/npm instalados.
- No se probó con escáner, impresora ni hardware real.
