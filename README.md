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

La rama recupera la fuente original, quita el consultor Gemini solicitado y agrega una compilación de Vite verificada en GitHub Actions. El panel ya no muestra porcentajes inventados; las pantallas usan formato argentino.

## Persistencia local y copias

Productos, ventas y cajas se guardan en IndexedDB, con migración automática de los datos existentes en `localStorage`. Al confirmar una venta se valida el stock actual y se registran la venta, el descuento de stock y el saldo de caja dentro de una única transacción local; si la validación falla, se rechaza el cobro sin aplicar esos cambios. Desde el Panel se puede descargar una copia JSON y restaurarla; restaurar reemplaza los datos actuales y pide confirmación.

Estos datos siguen siendo locales a este navegador/perfil y dispositivo: no hay sincronización ni base compartida, autenticación o cifrado de la base o del archivo de copia. Guardá los respaldos en un lugar privado y distinto del equipo. Esta mejora no vuelve al prototipo apto para ventas reales: faltan pruebas de recuperación en equipos reales, permisos, sincronización multi-caja, controles de caja, compras/proveedores y ARCA.

A pedido de la usuaria, se eliminó de esta copia la función de consultor IA, el menú asociado y el código de conexión a Gemini. El POS no necesita Gemini para vender ni administrar el inventario.

La hoja Tailwind y la tipografía todavía se cargan desde CDNs externos como en el prototipo original; el build no es completamente autónomo sin internet. El empaquetado local de estilos queda para una etapa posterior.

No se declara licencia de redistribución en el repositorio original. Este archivo no concede derechos adicionales sobre el código. Si se va a distribuir la copia, primero hay que definir la licencia y conservar avisos de terceros.
